import { resolveTask } from "@/lib/ai/provider";
import { statusOf } from "@/lib/telemetry/aiLog";
import { AUDIO_PRICES_PER_MIN } from "@/config/pricing";
import { CostTracker } from "@/lib/ai/cost";
import { getAISettings } from "@/lib/server/settings";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/**
 * nex's voice with OpenAI (when the admin chose it): calm, warm and gently feminine, with a feeling that fits the
 * moment. Returns MP3. Text only goes out; nothing is stored. Cost is estimated from the length of speech
 * (≈ $0.015 per minute for gpt-4o-mini-tts at list prices) and logged under "Speech".
 */
const VOICE = process.env.NEX_TTS_VOICE || "coral";
const PERSONA =
  "You are nex, a kind cooking companion. Sound calm, warm and gently feminine, like a friendly companion rather than a person or a child: a mature, soft, unhurried voice, never shrill or high-pitched, with a natural Indian English accent. Pronounce Indian food words the Indian way (jeera, haldi, hing, tadka, katori, chammach, dal, ghee, masala). Speak clearly and at an easy pace for someone cooking, never rushed.";
const FEELING: Record<string, string> = {
  happy: "Feeling: cheerful and encouraging, a small smile in the voice.",
  excited: "Feeling: delighted, warm, but not loud or high.",
  celebrate: "Feeling: proud and happy, a little celebration.",
  cheer: "Feeling: encouraging, 'you can do it'.",
  proud: "Feeling: proud of the cook, warm.",
  ok: "Feeling: calm and reassuring.",
  tip: "Feeling: friendly, sharing a helpful secret.",
  explaining: "Feeling: patient and clear, like explaining to a friend.",
  thinking: "Feeling: thoughtful and gentle.",
  concerned: "Feeling: gentle concern, soft and calming, no panic.",
  worried: "Feeling: gentle concern, soft and calming, no panic.",
  oops: "Feeling: kind and reassuring, 'no problem, we can fix it'.",
  unsure: "Feeling: gentle and honest about not being sure.",
  alarm: "Feeling: a little urgent but calm — something needs attention now.",
  sleepy: "Feeling: quiet and soft.",
};

export async function POST(request: Request) {
  const pick = resolveTask("speaking", await getAISettings());
  if (!pick || pick.provider !== "openai" || !process.env.OPENAI_API_KEY) return Response.json({ error: "nex's voice runs in the browser right now." }, { status: 409 });
  if (!allow(request, "tts", 60)) return Response.json({ error: "Slow down" }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { text?: unknown; mood?: unknown; lang?: unknown; recipeId?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 600) : "";
  if (!text) return Response.json({ error: "Nothing to say" }, { status: 400 });
  const mood = typeof body?.mood === "string" ? body.mood : "";
  const lang = body?.lang === "hi" ? "Speak in Hindi." : body?.lang === "hinglish" ? "Speak natural Hinglish, the way it is written." : "";
  const tracker = new CostTracker("tts", typeof body?.recipeId === "string" ? body.recipeId.slice(0, 80) : undefined, "voice");
  const started = Date.now();
  const r = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model: pick.model, voice: VOICE, input: text, instructions: [PERSONA, FEELING[mood] ?? FEELING.ok, lang].filter(Boolean).join(" "), response_format: "mp3" }),
  }).catch(() => null);
  const seconds = text.split(/\s+/).length / 2.5; // ~150 words a minute
  tracker.add({
    label: `tts.${pick.model}`, provider: "openai", model: pick.model!, tokensIn: 0, tokensOut: 0,
    costUsd: (seconds / 60) * (AUDIO_PRICES_PER_MIN[pick.model!] ?? 0.015), priceKnown: pick.model! in AUDIO_PRICES_PER_MIN,
    chars: text.length, audioSeconds: Math.round(seconds * 10) / 10, ms: Date.now() - started, ok: Boolean(r?.ok), ...(r?.ok ? {} : statusOf(null, r?.status)),
  });
  if (!r?.ok || !r.body) return Response.json({ error: "Voice unavailable" }, { status: 502 });
  return new Response(r.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
