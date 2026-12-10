import "server-only";

/** Model ids come from env; these defaults are only used when env is empty. */
export const MODELS = {
  claude: () => process.env.CLAUDE_MODEL || "claude-opus-5-5",
  claudeCheap: () => process.env.CLAUDE_CHEAP_MODEL || "claude-haiku-5-5",
  openai: () => process.env.OPENAI_MODEL || "gpt-5.4-mini",
  openaiCheap: () => process.env.OPENAI_CHEAP_MODEL || "gpt-5.4-nano",
  gemini: () => process.env.GEMINI_MODEL || "gemini-flash-lite-latest",
  geminiEscalation: () => process.env.GEMINI_ESCALATION_MODEL || "gemini-flash-latest",
  /** Voice understanding: Claude's smallest, cheapest model (fast, ~$0.0001 a phrase). */
  voiceIntent: () => process.env.VOICE_INTENT_MODEL || "claude-haiku-5-5",
  openrouter: () => process.env.OPENROUTER_MODEL || "anthropic/claude-sonnet-5.5",
};

export type TextProviderName = "anthropic" | "openai" | "openrouter";

export function textProviderName(): TextProviderName | null {
  const pick = (process.env.AI_TEXT_PROVIDER || process.env.AI_PROVIDER || "").toLowerCase();
  if (pick === "anthropic" && process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (pick === "openai" && process.env.OPENAI_API_KEY) return "openai";
  if (pick === "openrouter" && process.env.OPENROUTER_API_KEY) return "openrouter";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.OPENAI_API_KEY) return "openai";
  return null;
}

/** Fallback provider when the primary fails (e.g. Claude down → OpenAI). */
export function fallbackProviderName(primary: TextProviderName): TextProviderName | null {
  if (primary !== "openai" && process.env.OPENAI_API_KEY) return "openai";
  if (primary !== "anthropic" && process.env.ANTHROPIC_API_KEY) return "anthropic";
  return null;
}

export const hasGemini = () => Boolean(process.env.GEMINI_API_KEY);
export const confidenceThreshold = () => Number(process.env.CONFIDENCE_THRESHOLD || 0.6);
