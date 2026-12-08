/**
 * USD per 1M tokens. Claude prices from Anthropic's published table; OpenAI and Gemini are approximate
 * list prices at the time of writing — override any entry with PRICING_JSON='{"model":[in,out]}'.
 */
const DEFAULT_PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "gpt-5.4-mini": [0.75, 4.5],
  "gpt-5.4-nano": [0.2, 1.25],
  "gemini-flash-lite-latest": [0.1, 0.4],
  "gemini-flash-latest": [0.3, 2.5],
};

let overrides: Record<string, [number, number]> | null = null;
function prices() {
  if (overrides === null) {
    try {
      overrides = process.env.PRICING_JSON ? JSON.parse(process.env.PRICING_JSON) : {};
    } catch {
      overrides = {};
    }
  }
  return { ...DEFAULT_PRICES, ...overrides };
}

export function costOf(model: string, tokensIn: number, tokensOut: number): number {
  const table = prices();
  const key = Object.keys(table).find((k) => model === k || model.startsWith(k + "-") || model.endsWith("/" + k)) ?? model;
  const p = table[key];
  if (!p) return 0;
  return (tokensIn * p[0] + tokensOut * p[1]) / 1_000_000;
}
