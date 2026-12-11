/** YouTube URL handling (shared by client and server). Network helpers live in lib/server/youtube-fetch.ts. */

const ID = /^[A-Za-z0-9_-]{11}$/;

export type LinkKind =
  | { kind: "youtube"; videoId: string; canonicalUrl: string; isShort: boolean; startSec: number | null }
  | { kind: "instagram"; url: string }
  | { kind: "web"; url: string }
  | { kind: "invalid"; reason: string };

function parseStart(v: string | null): number | null {
  if (!v) return null;
  if (/^\d+$/.test(v)) return Number(v);
  const m = v.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** Canonicalises watch, shorts, youtu.be, embed, live, m. and music. links to one video id. */
export function classifyLink(input: string): LinkKind {
  const raw = input.trim();
  if (!raw) return { kind: "invalid", reason: "Paste a link first." };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { kind: "invalid", reason: "That doesn't look like a link." };
  }
  if (!/^https?:$/.test(url.protocol)) return { kind: "invalid", reason: "Only web links work." };
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  let isShort = false;

  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "watch") id = url.searchParams.get("v");
    else if (["shorts", "embed", "live", "v", "e"].includes(parts[0])) {
      id = parts[1] ?? null;
      isShort = parts[0] === "shorts";
    } else if (!parts.length && url.searchParams.get("v")) id = url.searchParams.get("v");
    if (!id) return { kind: "invalid", reason: "That YouTube link isn't a single video (channels and playlists don't work yet)." };
  } else if (host === "instagram.com" || host === "instagr.am") {
    return { kind: "instagram", url: url.toString() };
  } else {
    if (!url.hostname.includes(".")) return { kind: "invalid", reason: "That doesn't look like a link." };
    return { kind: "web", url: url.toString() };
  }

  if (!id || !ID.test(id)) return { kind: "invalid", reason: "That YouTube link looks incomplete. Copy it again from the Share button." };
  return {
    kind: "youtube",
    videoId: id,
    canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
    isShort,
    startSec: parseStart(url.searchParams.get("t") ?? url.searchParams.get("start")),
  };
}

export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** Privacy-friendly embed that only loads when tapped (see components/recipe/VideoEmbed.tsx). */
export const youtubeEmbed = (id: string, startSec?: number | null, opts: { endSec?: number | null; muted?: boolean } = {}) =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1${startSec ? `&start=${Math.max(0, Math.floor(startSec))}` : ""}${
    opts.endSec ? `&end=${Math.max(1, Math.ceil(opts.endSec))}` : ""
  }${opts.muted ? "&mute=1" : ""}`;

/** The part of the video for one step: from its timestamp to the next step's (5 s to 3 min). */
export function stepClipRange(steps: Array<{ timestampSec?: number | null }>, i: number): { start: number; end: number } | null {
  const start = steps[i]?.timestampSec;
  if (start == null) return null;
  const next = steps.slice(i + 1).find((s) => s.timestampSec != null && s.timestampSec > start)?.timestampSec;
  const end = Math.min(start + 180, Math.max(start + 5, next ?? start + 60));
  return { start, end };
}

export const youtubeAt = (id: string, startSec?: number | null) =>
  `https://www.youtube.com/watch?v=${id}${startSec ? `&t=${Math.max(0, Math.floor(startSec))}s` : ""}`;

/** Chapters from description lines like "0:00 Intro" / "02:15 Tadka". Needs ≥2 lines starting at 0:00. */
export function parseChapters(description: string): Array<{ title: string; startSec: number }> {
  const out: Array<{ title: string; startSec: number }> = [];
  for (const line of description.split("\n")) {
    const m = line.trim().match(/^\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*[-–—:|]?\s*(.+)$/);
    if (!m) continue;
    const parts = m[1].split(":").map(Number);
    const sec = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
    out.push({ title: m[2].trim().slice(0, 80), startSec: sec });
  }
  if (out.length < 2 || out[0].startSec !== 0) return [];
  return out;
}

export function formatTimestamp(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return "";
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}
