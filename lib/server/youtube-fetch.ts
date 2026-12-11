import "server-only";
import { playabilityOf, type Playability } from "@/lib/youtubePlayability";
import { parseChapters, youtubeThumb } from "@/lib/youtube";

/**
 * Metadata + captions for a YouTube video, all from public endpoints (no yt-dlp, no download).
 * Every step is best-effort: YouTube sometimes blocks cloud IPs. The pipeline then relies on Gemini
 * (which watches the URL itself) or asks the user to paste the description.
 */

export interface VideoInfo {
  videoId: string;
  title: string;
  authorName: string;
  authorUrl: string | null;
  thumbnailUrl: string;
  description: string | null;
  lengthSec: number | null;
  chapters: Array<{ title: string; startSec: number }>;
  playability: Playability; // "blocked" = YouTube's bot check on our server, not the video
  captions: CaptionTrack[];
  isLive: boolean;
}

export interface CaptionTrack {
  url: string;
  lang: string;
  auto: boolean;
  name: string;
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export async function fetchOEmbed(videoId: string): Promise<{ title: string; author_name: string; author_url: string; thumbnail_url: string } | "unavailable" | null> {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": UA },
    });
    if (res.status === 404) return "unavailable";
    if (res.status === 401 || res.status === 403) return null; // embedding turned off (or blocked): not proof of anything
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** Extracts the JSON object assigned to `ytInitialPlayerResponse` in the watch page HTML. */
export function extractPlayerResponse(html: string): Record<string, unknown> | null {
  const marker = html.indexOf("ytInitialPlayerResponse = {");
  if (marker < 0) return null;
  const start = html.indexOf("{", marker);
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

type PR = {
  playabilityStatus?: { status?: string; reason?: string };
  videoDetails?: { title?: string; author?: string; shortDescription?: string; lengthSeconds?: string; channelId?: string; isLiveContent?: boolean };
  captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: Array<{ baseUrl: string; languageCode: string; kind?: string; name?: { simpleText?: string; runs?: Array<{ text: string }> } }> } };
};

export function fromPlayerResponse(videoId: string, pr: PR): Partial<VideoInfo> {
  const status = pr.playabilityStatus?.status;
  const playability: VideoInfo["playability"] = playabilityOf(status, pr.playabilityStatus?.reason);
  const vd = pr.videoDetails ?? {};
  const description = vd.shortDescription ?? null;
  const tracks = pr.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  return {
    videoId,
    title: vd.title,
    authorName: vd.author,
    authorUrl: vd.channelId ? `https://www.youtube.com/channel/${vd.channelId}` : null,
    description,
    lengthSec: vd.lengthSeconds ? Number(vd.lengthSeconds) : null,
    chapters: description ? parseChapters(description) : [],
    playability,
    isLive: Boolean(vd.isLiveContent),
    captions: tracks.map((t) => ({
      url: t.baseUrl,
      lang: t.languageCode,
      auto: t.kind === "asr",
      name: t.name?.simpleText ?? t.name?.runs?.map((r) => r.text).join("") ?? t.languageCode,
    })),
  };
}

async function fetchWatchPage(videoId: string): Promise<PR | null> {
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en&bpctr=9999999999&has_verified=1`, {
      headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", Cookie: "CONSENT=YES+cb; SOCS=CAI" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    return extractPlayerResponse(await res.text()) as PR | null;
  } catch {
    return null;
  }
}

/** The public player endpoint with a mobile client — often returns caption URLs that work without a page token. */
async function fetchInnertube(videoId: string): Promise<PR | null> {
  try {
    const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip" },
      body: JSON.stringify({ videoId, context: { client: { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 34, hl: "en" } } }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as PR;
  } catch {
    return null;
  }
}

/** Optional: official Data API for the description when the page is blocked. */
async function fetchDataApi(videoId: string): Promise<{ description: string; title: string; channelTitle: string; channelId: string } | null> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return null;
  try {
    // The key goes in a header, not the URL (URLs end up in logs).
    const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${videoId}`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const j = (await res.json()) as { items?: Array<{ snippet: { description: string; title: string; channelTitle: string; channelId: string } }> };
    return j.items?.[0]?.snippet ?? null;
  } catch {
    return null;
  }
}

export async function fetchVideoInfo(videoId: string, note: (s: string) => void = () => {}): Promise<VideoInfo | "unavailable" | null> {
  const [oembed, page] = await Promise.all([fetchOEmbed(videoId), fetchWatchPage(videoId)]);
  let pr = page ? fromPlayerResponse(videoId, page) : {};
  note(`oEmbed: ${oembed === "unavailable" ? "404 (no such video)" : oembed ? "ok" : "no answer"}`);
  note(`watch page: ${page ? `ok, playability=${pr.playability ?? "?"}, captions=${pr.captions?.length ?? 0}, description=${pr.description?.length ?? 0} chars` : "no answer"}`);
  if (!pr.captions?.length || !pr.description) {
    const it = await fetchInnertube(videoId);
    note(`player API: ${it ? "ok" : "no answer"}`);
    if (it) {
      const alt = fromPlayerResponse(videoId, it);
      pr = { ...alt, ...Object.fromEntries(Object.entries(pr).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length))) };
      if (alt.captions?.length) pr.captions = alt.captions;
    }
  }
  if (pr.playability === "private" || pr.playability === "removed") return "unavailable";
  // oEmbed 404 = no such video. (401/403 can just mean embedding is off, so that alone isn't "unavailable".)
  if (oembed === "unavailable" && !pr.title && pr.playability !== "blocked") return "unavailable";
  if (!pr.description) {
    const api = await fetchDataApi(videoId);
    note(`Data API: ${api ? `ok, description=${api.description?.length ?? 0} chars` : process.env.YOUTUBE_API_KEY ? "no answer" : "no key set"}`);
    if (api) pr = { ...pr, description: api.description, title: pr.title ?? api.title, authorName: pr.authorName ?? api.channelTitle, authorUrl: pr.authorUrl ?? `https://www.youtube.com/channel/${api.channelId}`, chapters: parseChapters(api.description) };
  }
  const oe = oembed && oembed !== "unavailable" ? oembed : null;
  const title = oe?.title ?? pr.title;
  const author = oe?.author_name ?? pr.authorName;
  if (!title && !author) return null;
  return {
    videoId,
    title: title ?? "Untitled video",
    authorName: author ?? "",
    authorUrl: oe?.author_url ?? pr.authorUrl ?? null,
    thumbnailUrl: oe?.thumbnail_url ?? youtubeThumb(videoId),
    description: pr.description ?? null,
    lengthSec: pr.lengthSec ?? null,
    chapters: pr.chapters ?? [],
    playability: pr.playability ?? "unknown",
    captions: pr.captions ?? [],
    isLive: pr.isLive ?? false,
  };
}

/** Picks the best caption track: manual > auto; English/Hindi first; then anything. */
export function pickTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  if (!tracks.length) return null;
  const score = (t: CaptionTrack) => (t.auto ? 0 : 10) + (t.lang.startsWith("en") ? 3 : t.lang.startsWith("hi") ? 2 : 0);
  return [...tracks].sort((a, b) => score(b) - score(a))[0];
}

/** Fetches a caption track as "[m:ss] text" lines. Returns null when YouTube refuses. */
export async function fetchTranscript(track: CaptionTrack): Promise<{ text: string; lang: string; auto: boolean } | null> {
  try {
    const url = track.url.includes("fmt=") ? track.url : `${track.url}&fmt=json3`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const body = await res.text();
    if (!body.trim()) return null;
    const lines: string[] = [];
    if (body.trim().startsWith("{")) {
      const j = JSON.parse(body) as { events?: Array<{ tStartMs?: number; segs?: Array<{ utf8?: string }> }> };
      for (const e of j.events ?? []) {
        const t = (e.segs ?? []).map((s) => s.utf8 ?? "").join("").replace(/\s+/g, " ").trim();
        if (t) lines.push(`[${Math.floor((e.tStartMs ?? 0) / 1000)}s] ${t}`);
      }
    } else {
      // srv1/xml fallback
      for (const m of body.matchAll(/<text start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g)) {
        const t = decodeEntities(m[2]).replace(/\s+/g, " ").trim();
        if (t) lines.push(`[${Math.floor(Number(m[1]))}s] ${t}`);
      }
    }
    if (!lines.length) return null;
    return { text: lines.join("\n"), lang: track.lang, auto: track.auto };
  } catch {
    return null;
  }
}

function decodeEntities(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
