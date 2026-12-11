import { resolveTask } from "@/lib/ai/provider";
import { statusOf } from "@/lib/telemetry/aiLog";
import { CostTracker } from "@/lib/ai/cost";
import { getAISettings } from "@/lib/server/settings";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/**
 * Speech to text with OpenAI. The browser sends only the stretch of audio where someone was speaking (its own
 * voice-activity check drops silence), as 16 kHz mono WAV. The audio is forwarded and dropped: never stored or logged.
 * Recipe words go in the prompt so "hing", "hara dhaniya" and "sukhi lal mirch" come back spelled right.
 */
const MAX_BYTES = 16_000 * 2 * 20 + 1024; // 20 s of 16-bit mono

/** USD per 1M tokens [text in, audio in, out]: approximate list prices at the time of writing. */
const STT_PRICES: Record<string, [number, number, number]> = {
  "gpt-4o-transcribe": [2.5, 6, 10],
  "gpt-4o-mini-transcribe": [1.25, 3, 5],
};

const clip = (v: FormDataEntryValue | null, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

export async function POST(request: Request) {
  const pick = resolveTask("hearing", await getAISettings());
  if (!pick || pick.provider !== "openai" || !process.env.OPENAI_API_KEY) return Response.json({ error: "Speech to text runs in the browser right now." }, { status: 409 });
  if (!allow(request, "stt", 40)) return Response.json({ error: "Slow down" }, { status: 429 });
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size < 1000) return Response.json({ text: "" });
  if (audio.size > MAX_BYTES) return Response.json({ error: "Too long" }, { status: 413 });
  const hints = clip(form!.get("hints"), 600);
  const lang = clip(form!.get("lang"), 10);
  const recipeId = clip(form!.get("recipeId"), 80) || undefined;
  const model = pick.model!;

  const body = new FormData();
  body.set("model", model);
  body.set("file", audio, "speech.wav");
  // Latin-script Hinglish so the on-device rules can read it; Devanagari only when the cook chose Hindi.
  body.set("language", lang === "hi" ? "hi" : "en");
  body.set("response_format", "json");
  body.append("include[]", "logprobs"); // how sure it is: noise "heard" as words comes back unsure
  body.set(
    "prompt",
    `A home cook talking to a cooking app, in English or Hinglish written in Latin letters (e.g. "dhaniya nahi hai", "agla step", "jeera le liya").${hints ? ` Words in this recipe: ${hints}.` : ""}`,
  );
  const tracker = new CostTracker("stt", recipeId, "voice");
  const audioSeconds = Math.round(((audio.size - 44) / (16000 * 2)) * 10) / 10; // the app sends 16 kHz mono 16-bit WAV
  const started = Date.now();
  try {
    const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body });
    const j = (await r.json().catch(() => null)) as { text?: string; logprobs?: Array<{ logprob?: number }>; usage?: { input_tokens?: number; output_tokens?: number; input_token_details?: { text_tokens?: number; audio_tokens?: number } } } | null;
    const u = j?.usage;
    const [pt, pa, po] = STT_PRICES[model] ?? [0, 0, 0];
    const costUsd = ((u?.input_token_details?.text_tokens ?? 0) * pt + (u?.input_token_details?.audio_tokens ?? 0) * pa + (u?.output_tokens ?? 0) * po) / 1e6;
    tracker.add({ label: `stt.${model}`, provider: "openai", model, tokensIn: u?.input_tokens ?? 0, tokensOut: u?.output_tokens ?? 0, costUsd, ms: Date.now() - started, ok: r.ok, audioSeconds, ...(r.ok ? {} : statusOf(null, r.status)) });
    if (!r.ok) return Response.json({ error: "Couldn't hear that" }, { status: 502 });
    const lp = (j?.logprobs ?? []).map((x) => x.logprob).filter((x): x is number => typeof x === "number");
    const confidence = lp.length ? Math.round(Math.exp(lp.reduce((a, b) => a + b, 0) / lp.length) * 1000) / 1000 : null;
    const text = (j?.text ?? "").trim();
    // On noise, speech to text can read the recipe words from our prompt back ("salt, haldi, hing, jeera"), sure
    // of itself. Three or more words that are all prompt hints = an echo, not the cook.
    const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? [];
    const hintWords = new Set(hints.toLowerCase().match(/[\p{L}]+/gu) ?? []);
    if (words.length >= 3 && words.every((w) => hintWords.has(w))) return Response.json({ text: "", confidence, echo: true });
    return Response.json({ text, confidence });
  } catch (e) {
    tracker.add({ label: `stt.${model}`, provider: "openai", model, tokensIn: 0, tokensOut: 0, costUsd: 0, ms: Date.now() - started, ok: false, audioSeconds, ...statusOf(e) });
    return Response.json({ error: "Couldn't hear that" }, { status: 502 });
  }
}
