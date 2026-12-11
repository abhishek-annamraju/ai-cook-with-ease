/**
 * OpenRouter model names for the models the app already uses, so switching the route keeps the same model.
 * "claude-haiku-5-5" → "anthropic/claude-haiku-5.5", "gpt-5.4-nano" → "openai/gpt-5.4-nano".
 * Override any of them with OPENROUTER_MODELS='{"claude-haiku-5-5":"anthropic/claude-haiku-4.5"}' (no code change).
 */
export function openRouterSlug(provider: string, model: string, overrides: Record<string, string> = readOverrides()): string {
  if (overrides[model]) return overrides[model];
  if (model.includes("/")) return model; // already an OpenRouter name
  if (provider === "anthropic") return `anthropic/${model.replace(/-(\d+)-(\d+)$/, "-$1.$2")}`;
  if (provider === "openai") return `openai/${model}`;
  return model;
}

let cached: Record<string, string> | null = null;
function readOverrides(): Record<string, string> {
  if (cached) return cached;
  try {
    const raw = typeof process !== "undefined" ? process.env.OPENROUTER_MODELS : undefined;
    cached = raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    cached = {};
  }
  return cached;
}
