/**
 * Every AI job in the app, the model it uses by default, and what the admin may switch it to.
 * Shared by the server (to pick the model) and the admin page (to show and change it). No secrets here.
 */
export type ProviderId = "anthropic" | "openai" | "browser";

export interface ModelChoice {
  id: string; // "anthropic:claude-haiku-5-5"
  provider: ProviderId;
  model: string;
  label: string;
}

export const MODEL_CHOICES: ModelChoice[] = [
  { id: "anthropic:claude-haiku-5-5", provider: "anthropic", model: "claude-haiku-5-5", label: "Claude Haiku 5.5 — cheapest Claude" },
  { id: "anthropic:claude-sonnet-5-5", provider: "anthropic", model: "claude-sonnet-5-5", label: "Claude Sonnet 5.5" },
  { id: "anthropic:claude-opus-5-5", provider: "anthropic", model: "claude-opus-5-5", label: "Claude Opus 5.5 — best quality" },
  { id: "openai:gpt-5.4-nano", provider: "openai", model: "gpt-5.4-nano", label: "GPT-5.4 nano — cheapest OpenAI" },
  { id: "openai:gpt-5.4-mini", provider: "openai", model: "gpt-5.4-mini", label: "GPT-5.4 mini" },
  // Hearing (speech to text). Approximate list prices; OpenAI is only sent audio while someone is speaking.
  { id: "auto-hearing", provider: "browser", model: "auto", label: "Auto — cheaper: browser first, OpenAI double-checks anything naming an ingredient" },
  { id: "openai:gpt-4o-transcribe", provider: "openai", model: "gpt-4o-transcribe", label: "OpenAI gpt-4o-transcribe — most accurate for Hinglish (recommended) · ≈$0.006/min of speech" },
  { id: "openai:gpt-4o-mini-transcribe", provider: "openai", model: "gpt-4o-mini-transcribe", label: "OpenAI gpt-4o-mini-transcribe — half the price, sometimes writes Hindi in Devanagari · ≈$0.003/min" },
  { id: "browser", provider: "browser", model: "web-speech", label: "Browser speech recognition — free (Chrome sends audio to Google, Safari to Apple)" },
];
// nex's voice (speaking).
MODEL_CHOICES.push(
  { id: "browser-voice", provider: "browser", model: "speech-synthesis", label: "Browser voice — free (depends on the device's voices)" },
  { id: "openai:gpt-4o-mini-tts", provider: "openai", model: "gpt-4o-mini-tts", label: "OpenAI gpt-4o-mini-tts — calm, warm, feminine Indian voice with feelings · ≈1.5¢ per minute spoken" },
);
export const SPEAKING_CHOICES = ["browser-voice", "openai:gpt-4o-mini-tts"];
export const HEARING_CHOICES = ["auto-hearing", "openai:gpt-4o-transcribe", "openai:gpt-4o-mini-transcribe", "browser"];
/** Understanding what a cook said or typed: only the two cheapest models, per the product decision. */
const CHEAPEST = ["anthropic:claude-haiku-5-5", "openai:gpt-5.4-nano"];
const ALL = MODEL_CHOICES.filter((c) => !HEARING_CHOICES.includes(c.id) && !SPEAKING_CHOICES.includes(c.id)).map((c) => c.id);

export type AITaskId = "hearing" | "speaking" | "voiceIntent" | "voiceFix" | "chat" | "gate" | "parsing" | "enrich" | "names" | "steps" | "versions" | "rescue";

export interface AITask {
  id: AITaskId;
  label: string;
  what: string;
  group: "Understanding the cook" | "Recipe parsing" | "Cooking help";
  /** "auto" = the deployment's default (primary provider from env, by tier); else a choice id. */
  defaultChoice: string;
  tier: "main" | "cheap";
  options: string[];
}

export const AI_TASKS: AITask[] = [
  { id: "speaking", group: "Understanding the cook", label: "nex's voice (speaking)", what: "How nex sounds. The OpenAI voice is told to sound calm, warm and gently feminine, with feelings that fit the moment (paid, so off until you choose it)", defaultChoice: "browser-voice", tier: "cheap", options: SPEAKING_CHOICES },
  { id: "hearing", group: "Understanding the cook", label: "Speech to text (hearing)", what: "Turns what the cook says into text. With OpenAI, audio is sent only while someone is speaking (silence never is), never stored", defaultChoice: "openai:gpt-4o-transcribe", tier: "cheap", options: HEARING_CHOICES },
  { id: "voiceIntent", group: "Understanding the cook", label: "Voice understanding", what: "Spoken phrases the on-device rules can't place (\"lighter on the stomach\")", defaultChoice: "anthropic:claude-haiku-5-5", tier: "cheap", options: CHEAPEST },
  { id: "voiceFix", group: "Understanding the cook", label: "Voice corrections", what: "When the cook says nex got it wrong (\"no, I meant…\"): works out the right action. Rare, so a stronger model", defaultChoice: "anthropic:claude-sonnet-5-5", tier: "main", options: ALL },
  { id: "chat", group: "Understanding the cook", label: "Ask nex (typed or spoken)", what: "Answers questions about the recipe, including swaps and alternative ingredients", defaultChoice: "anthropic:claude-haiku-5-5", tier: "cheap", options: CHEAPEST },
  { id: "gate", group: "Recipe parsing", label: "Is it a cooking video?", what: "A quick check before parsing; refuses non-recipes", defaultChoice: "auto", tier: "cheap", options: ALL },
  { id: "parsing", group: "Recipe parsing", label: "Recipe parsing", what: "Turns captions and description into ingredients and steps", defaultChoice: "auto", tier: "main", options: ALL },
  { id: "enrich", group: "Recipe parsing", label: "Simple steps & visual cues", what: "Plain-words steps, \"what it should look like\", tadka notes", defaultChoice: "auto", tier: "cheap", options: ALL },
  { id: "names", group: "Recipe parsing", label: "Hindi ingredient names", what: "Hindi names for each ingredient", defaultChoice: "auto", tier: "cheap", options: ALL },
  { id: "steps", group: "Cooking help", label: "Hindi steps", what: "Hindi steps for the helper page (once per recipe, then cached)", defaultChoice: "auto", tier: "cheap", options: ALL },
  { id: "versions", group: "Cooking help", label: "Personal versions", what: "Less oil, vrat, Jain, healthier… with ingredient alternatives", defaultChoice: "auto", tier: "main", options: ALL },
  { id: "rescue", group: "Cooking help", label: "Help! (fix a mistake)", what: "Too salty, burnt, too runny", defaultChoice: "auto", tier: "cheap", options: ALL },
];

export const taskById = (id: string) => AI_TASKS.find((t) => t.id === id);
export const choiceById = (id: string) => MODEL_CHOICES.find((c) => c.id === id);

/** Fixed parts of the voice system, shown for completeness (not switchable yet: the alternatives are paid or store audio). */
export const FIXED_SYSTEMS = [
  { label: "Video understanding", value: "Gemini (only when captions aren't enough)", note: "Set with GEMINI_MODEL; off without a Gemini key." },
];

/** Validates a saved settings object: unknown tasks or choices not allowed for that task are dropped. */
export function cleanSettings(raw: unknown): Partial<Record<AITaskId, string>> {
  const out: Partial<Record<AITaskId, string>> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const t = taskById(k);
    if (t && typeof v === "string" && (v === "auto" || t.options.includes(v))) out[t.id] = v;
  }
  return out;
}
