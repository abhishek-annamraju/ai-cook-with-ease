import "server-only";
import { createHash } from "node:crypto";
import { classifyLink } from "@/lib/youtube";
import { fetchTranscript, fetchVideoInfo, pickTrack, type VideoInfo } from "@/lib/server/youtube-fetch";
import { safeFetch, FetchBlockedError } from "@/lib/server/fetch-guard";
import { parsePage } from "./jsonld";
import { isEmptyRecipe, heuristicIngredients, looksLikeFullRecipe } from "./heuristic";
import { AIRefusalError, AIUnavailableError, geminiProvider, withTask, type Part } from "@/lib/ai/provider";
import { CostTracker } from "@/lib/ai/cost";
import { MODELS, confidenceThreshold, hasGemini, textProviderName } from "@/lib/ai/config";
import { EXTRACT_SCHEMA, EXTRACT_VERSION, extractSystemPrompt, type ExtractOutput } from "@/lib/ai/prompts/extract_recipe";
import { GATE_SCHEMA, GATE_SYSTEM, GATE_VERSION, type GateOutput } from "@/lib/ai/prompts/is_cooking_video";
import { ENRICH_SCHEMA, ENRICH_SYSTEM, ENRICH_VERSION, type EnrichOutput } from "@/lib/ai/prompts/eli5_and_cues";
import { TRANSLATE_SCHEMA, TRANSLATE_SYSTEM, TRANSLATE_VERSION, type TranslateOutput } from "@/lib/ai/prompts/translate_names";
import { applyEnrichment, buildRecipe, type BuildMeta } from "@/lib/recipe/build";
import { getRecipe, isTakenDown, putRecipe } from "@/lib/server/store";
import { hasProfanity, isBlockedHost, redactPII, wrapSource } from "@/lib/safety";
import { findGlossary } from "@/lib/glossary";
import type { Creator, Recipe, StreamEvent } from "@/lib/types";

export type ExtractInput =
  | { kind: "url"; url: string; retry?: boolean; noCache?: boolean } // noCache: read it again, same models (evaluation first run)
  | { kind: "text"; text: string; sourceUrl?: string | null; creatorName?: string | null; ownRecipe?: boolean; retry?: boolean }
  | { kind: "image"; base64: string; mediaType: string; sourceUrl?: string | null; creatorName?: string | null; ownRecipe?: boolean };

class Stop extends Error {
  constructor(public event: Extract<StreamEvent, { type: "error" }>) {
    super(event.code);
  }
}
const stop = (code: Extract<StreamEvent, { type: "error" }>["code"], message: string, hint?: string) => new Stop({ type: "error", code, message, hint });
const progress = (stage: string, message: string): StreamEvent => ({ type: "progress", stage, message });
let quotaGuard: () => boolean = () => true;
/** Called after a cache miss, right before we spend money. Cache hits are always free. */
function spend() {
  if (!quotaGuard()) throw stop("quota", "You've cooked up a storm today! New recipes are limited per day to keep this free.", "Recipes already in my book still open instantly. Try a new one tomorrow.");
}
/** The video model failed and the captions/description had no recipe. Out of credits/quota is the server's problem, not the video's. */
function cantWatch(why: string) {
  const outOfCredits = /\b(402|429)\b|RESOURCE_EXHAUSTED|quota|credits/i.test(why);
  return outOfCredits
    ? stop("ai_down", "My video-watching is out of credits on this server right now, and this video's description doesn't have the recipe written in it.", "Paste the recipe text or a screenshot of the ingredients, with the creator's name — that still works.")
    : stop("no_content", "I couldn't watch this video just now, and its description doesn't have the recipe written in it.", "Try again in a minute, or paste the recipe text with the creator's name.");
}

/** Keeps keys and tokens out of on-screen notes. */
const clean = (s: string) => s.replace(/(AIza|sk-)[\w-]+/g, "[hidden]").replace(/(key|token|secret)=\S+/gi, "$1=[hidden]").slice(0, 300);
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

/** The cache key a link maps to (used by takedowns too). Null for links we don't handle. */
export function recipeKeyForUrl(raw: string): string | null {
  const link = classifyLink(raw);
  if (link.kind === "youtube") return `yt_${link.videoId}`;
  if (link.kind === "web") return `w_${hash(link.url.replace(/[#?].*$/, ""))}`;
  return null;
}

/** Runs the whole extraction and yields friendly progress lines in nex's voice. */
export async function* extractRecipe(input: ExtractInput, opts: { allowCostlyWork?: () => boolean } = {}): AsyncGenerator<StreamEvent> {
  const started = Date.now();
  quotaGuard = opts.allowCostlyWork ?? (() => true);
  const trace: string[] = [];
  const withTrace = (ev: Extract<StreamEvent, { type: "error" }>) => (trace.length ? { ...ev, debug: [...trace, `after ${((Date.now() - started) / 1000).toFixed(1)}s`].map(clean) } : ev);
  try {
    if (input.kind === "url") yield* fromUrl(input, started, trace);
    else if (input.kind === "text") yield* fromText(input, started);
    else yield* fromImage(input, started);
  } catch (e) {
    if (e instanceof Stop) {
      yield withTrace(e.event);
      return;
    }
    if (e instanceof AIUnavailableError) {
      yield { type: "error", code: "ai_down", message: "nex is resting right now (no AI is set up on this server).", hint: "Try again later." };
      return;
    }
    if (e instanceof AIRefusalError) {
      yield { type: "error", code: "unsafe", message: "I can't help with this one.", hint: "Try a different cooking video." };
      return;
    }
    console.error(`extract: unexpected failure (${e instanceof Error ? e.name + ": " + e.message.slice(0, 120) : "unknown"})`);
    // A short reason (no secrets) so a screenshot of this message tells us what broke.
    const ref = e instanceof Error ? e.message.replace(/(key|token|secret)[=:]?\S*/gi, "").replace(/\s+/g, " ").slice(0, 90) : "unknown";
    trace.push(`unexpected: ${e instanceof Error ? `${e.name}: ${e.message.slice(0, 200)}` : "unknown"}`);
    yield withTrace({ type: "error", code: "internal", message: "Arre, something went wrong in my kitchen.", hint: `Tap retry — if it keeps happening, paste the recipe text instead. (Reason: ${ref})` });
  }
}

// ------------------------------------------------------------------ URL inputs
async function* fromUrl(input: { url: string; retry?: boolean; noCache?: boolean }, started: number, trace: string[] = []): AsyncGenerator<StreamEvent> {
  const link = classifyLink(input.url);
  trace.push(`link: ${link.kind}${link.kind === "youtube" ? ` ${link.videoId}` : ""}${input.retry ? " (retry)" : ""}`);
  if (link.kind === "invalid") throw stop("bad_url", link.reason);
  if (link.kind === "instagram")
    throw stop("instagram_soon", "Instagram is coming soon!", "For now, open the reel, copy its caption and paste it below with the creator's handle — I'll do the rest.");
  if (link.kind === "web") {
    yield* fromWeb(link.url, started, input.retry);
    return;
  }

  const id = `yt_${link.videoId}`;
  if (await isTakenDown(id)) throw stop("blocked", "The creator asked us not to show this recipe.", "Please watch it on their channel.");
  if (!input.retry && !input.noCache) {
    yield progress("cache", "Let me check my recipe book…");
    const cached = await getRecipe(id);
    if (cached) {
      yield { type: "done", recipe: cached, cached: true, lowConfidence: cached.extraction.overallConfidence < confidenceThreshold() };
      return;
    }
  }

  spend();
  yield progress("metadata", "Looking at the video…");
  const info = await fetchVideoInfo(link.videoId, (s) => trace.push(s));
  if (info && info !== "unavailable") trace.push(`video: "${info.title.slice(0, 60)}" by ${info.authorName || "?"}, ${info.lengthSec ?? "?"}s, playability=${info.playability}, captions=${info.captions.length}, chapters=${info.chapters.length}`);
  if (info === "unavailable") throw stop("unavailable", "This video is private, removed or age-restricted, so I can't see it.", "Try another link, or paste the recipe text.");
  if (!info) {
    // Can't confirm who made it → no attribution, no recipe.
    throw stop("no_attribution", "I couldn't reach YouTube to confirm who made this video.", "Try again in a minute, or paste the description with the creator's name.");
  }
  if (!info.authorName) throw stop("no_attribution", "I couldn't find who made this video, so I won't copy it.", "Paste the recipe with the creator's name instead.");
  if (info.isLive && !info.lengthSec) throw stop("no_content", "This is a live stream — I can only read finished videos.");

  const creator: Creator = { name: info.authorName, handle: null, channelUrl: info.authorUrl };
  const tracker = new CostTracker("extract", id);

  // Captions (best effort).
  let transcript: { text: string; lang: string; auto: boolean } | null = null;
  const track = pickTrack(info.captions);
  if (track) {
    yield progress("captions", track.lang.startsWith("hi") ? "Listening to the Hindi narration…" : "Listening to what they say…");
    transcript = await fetchTranscript(track);
    trace.push(`captions ${track.lang}${track.auto ? " (auto)" : ""}: ${transcript ? `${transcript.text.length} chars` : "YouTube refused"}`);
  }
  const description = info.description?.trim() || "";

  // Cheap gate: is this a cooking video?
  yield progress("gate", "Is this really a recipe? Let me see…");
  const gate = await runGate(info, description, transcript?.text ?? "", tracker);
  trace.push(`gate: ${gate ? gate.verdict : "skipped/failed"}`);
  if (gate?.unsafe) throw stop("unsafe", "This video isn't something I can help with.", "Try a cooking video instead.");
  if (gate && (gate.verdict === "not_food" || gate.verdict === "food_not_recipe")) {
    throw stop(
      "not_cooking",
      gate.verdict === "food_not_recipe" ? "This looks like a food video, but nobody's cooking a recipe in it." : "This doesn't look like a cooking video.",
      `(${gate.reason}) Paste a recipe video and I'll write it down for you.`,
    );
  }

  const fullInDescription = gate?.descriptionHasFullRecipe || looksLikeFullRecipe(description);
  let extracted: ExtractOutput | null = null;
  let meta: BuildMeta = {
    id,
    sourceUrl: link.canonicalUrl,
    platform: "youtube",
    videoId: link.videoId,
    thumbnailUrl: info.thumbnailUrl,
    creator,
    chapters: info.chapters,
    lengthSec: info.lengthSec,
    inputKind: "description",
  };
  const pipeline: string[] = [input.retry ? "retry" : "cache-miss"];

  let geminiError: string | null = null;
  const textMaterial = [
    `Title: ${info.title}\nChannel: ${info.authorName}`,
    info.chapters.length ? `Chapters:\n${info.chapters.map((c) => `[${c.startSec}s] ${c.title}`).join("\n")}` : "",
    description ? wrapSource("video_description_by_creator", description, 15_000) : "",
    transcript ? wrapSource(`transcript_${transcript.lang}${transcript.auto ? "_auto_generated" : ""}`, transcript.text, 50_000) : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  if (fullInDescription && !input.retry) {
    yield progress("caption-first", "The creator wrote the recipe in the description — reading that first (cheapest!)…");
    pipeline.push("description");
    extracted = await runExtract("text", [{ type: "text", text: textMaterial }], tracker);
    trace.push(`description-first read: ${extracted.ingredients?.length ?? 0} ingredients, ${extracted.steps?.length ?? 0} steps`);
    meta = { ...meta, inputKind: transcript ? "transcript" : "description" };
  } else if (!hasGemini()) {
    trace.push("gemini: no GEMINI_API_KEY on this server");
  }
  if (!extracted && (!fullInDescription || input.retry) && hasGemini()) {
    yield progress("video", input.retry ? "Watching it again, more carefully this time…" : "Watching the video closely (this takes ~30 seconds)…");
    pipeline.push(input.retry ? "gemini-escalated" : "gemini");
    try {
      const watch = (escalate: boolean) =>
        geminiProvider.generateStructured<ExtractOutput>({
          label: EXTRACT_VERSION,
          system: extractSystemPrompt("video"),
          parts: [
            { type: "youtube", url: link.canonicalUrl },
            { type: "text", text: `Video metadata and creator's description (data, for context):\n${textMaterial.slice(0, 20_000)}` },
          ],
          schema: EXTRACT_SCHEMA as unknown as Record<string, unknown>,
          schemaName: "recipe",
          tracker,
          escalate,
        });
      trace.push(`gemini watch: ${input.retry ? MODELS.geminiEscalation() : MODELS.gemini()}`);
      extracted = await watch(Boolean(input.retry));
      trace.push(`gemini: ${extracted.isRecipe ? "recipe" : "not a recipe"}, ${extracted.ingredients?.length ?? 0} ingredients, ${extracted.steps?.length ?? 0} steps`);
      // The light model sometimes says "it's a recipe" but writes nothing down: look again with the stronger one, once.
      if (isEmptyRecipe(extracted) && !input.retry) {
        console.error("extract: gemini returned an empty recipe, watching again with the escalation model");
        pipeline.push("gemini-empty", "gemini-escalated");
        yield progress("video", "That was too quick a look — watching it again, more carefully…");
        trace.push(`gemini watch again: ${MODELS.geminiEscalation()}`);
        extracted = await watch(true);
        trace.push(`gemini: ${extracted.isRecipe ? "recipe" : "not a recipe"}, ${extracted.ingredients?.length ?? 0} ingredients, ${extracted.steps?.length ?? 0} steps`);
      }
      if (isEmptyRecipe(extracted)) {
        console.error("extract: gemini returned an empty recipe twice, falling back to text");
        pipeline.push("gemini-empty");
        geminiError = "the video model saw no ingredients or steps";
        extracted = null;
      } else meta = { ...meta, inputKind: "video" };
    } catch (e) {
      // Watching failed (Gemini error, quota, video access…): read the captions/description instead, if there are any.
      console.error(`extract: gemini failed, falling back to text (${e instanceof Error ? e.message.slice(0, 240) : "unknown"})`);
      pipeline.push("gemini-failed");
      geminiError = e instanceof Error ? e.message.slice(0, 120) : "unknown";
      trace.push(`gemini failed: ${e instanceof Error ? e.message.slice(0, 240) : "unknown"}`);
    }
  }
  if (!extracted && (transcript || description.length > 200 || info.chapters.length >= 3)) {
    yield progress("transcript", transcript ? "Writing down every step they mention…" : "Reading the description carefully…");
    pipeline.push(transcript ? "transcript" : "description");
    extracted = await runExtract("text", [{ type: "text", text: textMaterial }], tracker);
    trace.push(`text read (${transcript ? "captions" : "description"}): ${extracted.ingredients?.length ?? 0} ingredients, ${extracted.steps?.length ?? 0} steps`);
    // Nothing in the words either: say what really happened instead of "couldn't find the ingredients".
    if (geminiError && (isEmptyRecipe(extracted) || !extracted.isRecipe)) throw cantWatch(geminiError);
    meta = {
      ...meta,
      inputKind: transcript ? "transcript" : "description",
      inputPenalty: transcript ? 0.05 : 0.1,
      extraWarnings: ["I read the captions and description but didn't watch the video, so amounts shown only on screen may be missing."],
    };
  } else if (!extracted) {
    const lines = heuristicIngredients(description);
    if (geminiError) throw cantWatch(geminiError);
    if (info.playability === "blocked") {
      throw stop(
        "no_content",
        "YouTube didn't let me read this video from my server just now (it sometimes blocks cloud servers). The video itself looks fine.",
        "Try again in a minute, or paste the recipe text or the video description with the creator's name.",
      );
    }
    throw stop(
      "no_content",
      "I couldn't read enough from this video — it has no captions and a short description.",
      lines.length ? "Paste the recipe text (or a screenshot of the ingredients) and I'll do the rest." : "Paste the recipe text or a screenshot, with the creator's name.",
    );
  }

  yield* finish(extracted, { ...meta, sourceText: [description, transcript?.text ?? ""].join("\n") }, tracker, pipeline, started);
}

async function* fromWeb(url: string, started: number, retry?: boolean): AsyncGenerator<StreamEvent> {
  const host = new URL(url).hostname;
  if (isBlockedHost(host)) throw stop("blocked", "I don't read pages from that site.");
  const id = `w_${hash(url.replace(/[#?].*$/, ""))}`;
  if (await isTakenDown(id)) throw stop("blocked", "The creator asked us not to show this recipe.");
  if (!retry) {
    const cached = await getRecipe(id);
    if (cached) {
      yield { type: "done", recipe: cached, cached: true, lowConfidence: cached.extraction.overallConfidence < confidenceThreshold() };
      return;
    }
  }
  spend();
  yield progress("fetch", "Opening the recipe page…");
  let page;
  try {
    page = await safeFetch(url);
  } catch (e) {
    if (e instanceof FetchBlockedError) throw stop("blocked", "I can't open that link.", "Only public web pages work.");
    throw stop("unavailable", "That page didn't open for me.", "Check the link, or paste the recipe text.");
  }
  if (page.status >= 400) throw stop("unavailable", `That page answered with an error (${page.status}).`, "Paste the recipe text instead.");
  if (!page.contentType.includes("html")) throw stop("no_content", "That link isn't a web page I can read.");
  const parsed = parsePage(page.body);
  const creatorName = parsed.author || parsed.siteName || host.replace(/^www\./, "");
  const tracker = new CostTracker("extract", id);
  yield progress("read", parsed.hasJsonLd ? "Found a neat recipe card on the page…" : "Reading the page…");
  const extracted = await runExtract("text", [{ type: "text", text: `Page: ${parsed.title ?? ""}\nSite: ${parsed.siteName ?? host}\n\n${wrapSource("web_page", parsed.text, 40_000)}` }], tracker);
  yield* finish(
    extracted,
    {
      id,
      sourceUrl: url,
      platform: "blog",
      thumbnailUrl: parsed.image,
      creator: { name: creatorName, handle: null, channelUrl: `https://${host}` },
      inputKind: "page",
      sourceText: parsed.text,
    },
    tracker,
    [retry ? "retry" : "cache-miss", parsed.hasJsonLd ? "jsonld" : "page-text"],
    started,
  );
}

// ------------------------------------------------------------------ pasted text / photo
function pastedCreator(sourceUrl?: string | null, creatorName?: string | null, own?: boolean): { creator: Creator; sourceUrl: string } {
  if (own) return { creator: { name: creatorName?.trim() || "Your own recipe" }, sourceUrl: sourceUrl?.trim() || "own-recipe" };
  const name = creatorName?.trim();
  const url = sourceUrl?.trim();
  if (!name || !url) throw stop("no_attribution", "Who made this recipe? Add the creator's name and the link it came from.", "No attribution, no recipe — it's only fair to the cook who made it. (Tick 'my own recipe' if it's yours.)");
  return { creator: { name, handle: name.startsWith("@") ? name : null, channelUrl: null }, sourceUrl: url };
}

async function* fromText(input: Extract<ExtractInput, { kind: "text" }>, started: number): AsyncGenerator<StreamEvent> {
  const text = input.text.trim();
  if (text.length < 40) throw stop("no_content", "That's a bit short for a recipe.", "Paste the full ingredients and method.");
  if (hasProfanity(text)) throw stop("unsafe", "Let's keep the kitchen friendly.", "Remove the bad words and try again.");
  const { creator, sourceUrl } = pastedCreator(input.sourceUrl, input.creatorName, input.ownRecipe);
  const link = sourceUrl.startsWith("http") ? classifyLink(sourceUrl) : null;
  const id = `t_${hash(redactPII(text))}`;
  const cached = input.retry ? null : await getRecipe(id);
  if (cached) {
    yield { type: "done", recipe: cached, cached: true, lowConfidence: cached.extraction.overallConfidence < confidenceThreshold() };
    return;
  }
  spend();
  const tracker = new CostTracker("extract", id);
  yield progress("read", "Reading your recipe…");
  const extracted = await runExtract("text", [{ type: "text", text: wrapSource("pasted_by_user", text, 40_000) }], tracker);
  yield* finish(
    extracted,
    {
      id,
      sourceUrl,
      platform: link?.kind === "instagram" ? "instagram" : link?.kind === "youtube" ? "youtube" : "text",
      videoId: link?.kind === "youtube" ? link.videoId : null,
      creator,
      inputKind: "text",
      sourceText: text,
    },
    tracker,
    ["pasted-text"],
    started,
  );
}

async function* fromImage(input: Extract<ExtractInput, { kind: "image" }>, started: number): AsyncGenerator<StreamEvent> {
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(input.mediaType)) throw stop("no_content", "Please share a photo (JPG, PNG or WebP).");
  if (input.base64.length > 7_000_000) throw stop("no_content", "That photo is too big — try a smaller screenshot.");
  const { creator, sourceUrl } = pastedCreator(input.sourceUrl, input.creatorName, input.ownRecipe);
  const id = `p_${hash(input.base64.slice(0, 200_000))}`;
  spend();
  const tracker = new CostTracker("extract", id);
  yield progress("read", "Reading the photo, letter by letter…");
  const extracted = await runExtract("image", [{ type: "image", mediaType: input.mediaType, base64: input.base64 }, { type: "text", text: "Extract the recipe from this image." }], tracker);
  // The photo itself is never stored: only the derived recipe.
  yield* finish(extracted, { id, sourceUrl, platform: "photo", creator, inputKind: "image" }, tracker, ["photo"], started);
}

// ------------------------------------------------------------------ shared steps
async function runGate(info: VideoInfo, description: string, transcript: string, tracker: CostTracker): Promise<GateOutput | null> {
  if (!textProviderName()) return null;
  try {
    return await withTask("gate", (p, model) =>
      p.generateStructured<GateOutput>({
        label: GATE_VERSION,
        system: GATE_SYSTEM,
        tier: "cheap",
        model,
        maxTokens: 2000,
        schema: GATE_SCHEMA as unknown as Record<string, unknown>,
        schemaName: "gate",
        parts: [
          {
            type: "text",
            text: `Title: ${info.title}\nChannel: ${info.authorName}\nLength: ${info.lengthSec ?? "?"}s\n${wrapSource("description", description, 4000)}\n${wrapSource("transcript_start", transcript, 3000)}`,
          },
        ],
        tracker,
      }),
    );
  } catch (e) {
    if (e instanceof AIRefusalError) return { verdict: "not_food", reason: "declined", descriptionHasFullRecipe: false, language: "other", unsafe: true };
    return null; // the gate is an optimisation — the extractor also refuses non-recipes
  }
}

async function runExtract(mode: "text" | "image", parts: Part[], tracker: CostTracker): Promise<ExtractOutput> {
  return withTask("parsing", (p, model) =>
    p.generateStructured<ExtractOutput>({
      label: EXTRACT_VERSION,
      system: extractSystemPrompt(mode),
      parts,
      schema: EXTRACT_SCHEMA as unknown as Record<string, unknown>,
      schemaName: "recipe",
      tier: "main",
      model,
      tracker,
    }),
  );
}

async function* finish(x: ExtractOutput, meta: BuildMeta, tracker: CostTracker, pipeline: string[], started: number): AsyncGenerator<StreamEvent> {
  if (!x.isRecipe) throw stop("not_cooking", "I watched it, but I couldn't find a recipe to follow.", x.refusalReason ? `(${x.refusalReason})` : "Try a video where someone cooks a dish step by step.");
  if (!x.steps?.length && !x.ingredients?.length) throw stop("no_content", "I couldn't find the ingredients or steps.", "Paste the recipe text or a screenshot.");

  yield progress("structure", `Spotted ${x.ingredients.length} ingredients and ${x.steps.length} steps. Working out the quantities…`);
  let recipe = buildRecipe(x, meta);

  // ELI5 + doneness + visual cues + tadka (cheap model). Optional: the recipe stands without it.
  yield progress("eli5", recipe.steps.some((s) => /tadka|temper|chhaunk/i.test(s.text)) ? "Working out the tadka order…" : "Making each step easy to follow…");
  try {
    const enrich = await withTask("enrich", (p, model) =>
      p.generateStructured<EnrichOutput>({
        label: ENRICH_VERSION,
        system: ENRICH_SYSTEM,
        tier: "cheap",
        model,
        schema: ENRICH_SCHEMA as unknown as Record<string, unknown>,
        schemaName: "enrich",
        parts: [{ type: "text", text: JSON.stringify({ title: recipe.title, steps: recipe.steps.map((s) => ({ idx: s.idx, text: s.text })), ingredients: recipe.ingredients.map((i) => i.nameEn) }) }],
        tracker,
      }),
    );
    recipe = applyEnrichment(recipe, enrich);
  } catch {
    recipe.extraction.warnings.push("Simple-language steps weren't ready this time.");
  }

  // Hindi names: glossary first; only unknown NAMES (no numbers) go to the model.
  const unknownNames = recipe.ingredients.filter((i) => !i.nameHi).map((i) => i.nameEn);
  if (unknownNames.length || !recipe.titleHi) {
    try {
      const t = await withTask("names", (p, model) =>
        p.generateStructured<TranslateOutput>({
          label: TRANSLATE_VERSION,
          system: TRANSLATE_SYSTEM,
          tier: "cheap",
          model,
          maxTokens: 3000,
          schema: TRANSLATE_SCHEMA as unknown as Record<string, unknown>,
          schemaName: "names",
          parts: [{ type: "text", text: JSON.stringify([recipe.title.replace(/\d+/g, ""), ...unknownNames.map((n) => n.replace(/\d+/g, ""))]) }],
          tracker,
        }),
      );
      const map = new Map(t.items.map((it) => [it.input.toLowerCase(), it]));
      recipe.titleHi = map.get(recipe.title.replace(/\d+/g, "").toLowerCase())?.hi ?? null;
      for (const ing of recipe.ingredients) {
        if (ing.nameHi) continue;
        const hit = map.get(ing.nameEn.toLowerCase());
        if (hit) {
          ing.nameHi = hit.hi;
          if (!findGlossary(ing.canonical)) ing.canonical = hit.canonical.toLowerCase();
        }
      }
    } catch {
      /* names stay English */
    }
  }

  const t = tracker.totals;
  recipe.extraction = {
    ...recipe.extraction,
    pipeline,
    model: tracker.models.join(" + "),
    costUsd: Math.round(t.costUsd * 1_000_000) / 1_000_000,
    tokensIn: t.tokensIn,
    tokensOut: t.tokensOut,
    promptVersions: [...new Set(tracker.calls.map((c) => c.label))],
    durationMs: Date.now() - started,
  };

  // Attribution gate (again, on the final object).
  if (!recipe.creator?.name || !recipe.sourceUrl) throw stop("no_attribution", "I couldn't confirm who made this, so I won't save it.");

  const low = recipe.extraction.overallConfidence < confidenceThreshold();
  await putRecipe(recipe);
  yield { type: "done", recipe, cached: false, lowConfidence: low };
}

export type { Recipe };
