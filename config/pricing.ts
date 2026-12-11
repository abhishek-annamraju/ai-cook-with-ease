/**
 * AI prices in US dollars. Edit here (or override token prices with PRICING_JSON='{"model":[in,out]}').
 * Token models: $ per 1M input / output tokens. Audio: $ per minute of audio. Unknown prices stay unknown —
 * a call on a model that isn't listed is logged with price_known = false and shown as "unknown", never as $0.
 */
export const PRICING_LAST_CHECKED = "2026-12-11"; // Anthropic's published table; OpenAI and Gemini list prices as known then

export const TOKEN_PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "gpt-5.4-mini": [0.75, 4.5],
  "gpt-5.4-nano": [0.2, 1.25],
  "gemini-flash-lite-latest": [0.1, 0.4],
  "gemini-flash-latest": [0.3, 2.5],
};

/** $ per minute of audio (speech to text: per minute heard; text to speech: per minute spoken). */
export const AUDIO_PRICES_PER_MIN: Record<string, number> = {
  "gpt-4o-transcribe": 0.006,
  "gpt-4o-mini-transcribe": 0.003,
  "gpt-4o-mini-tts": 0.015,
};
