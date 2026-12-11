import { TOKEN_PRICES } from "@/config/pricing";
/**
 * USD per 1M tokens. Claude prices from Anthropic's published table; OpenAI and Gemini are approximate
 * list prices at the time of writing — override any entry with PRICING_JSON='{"model":[in,out]}'.
 */
const DEFAULT_PRICES: Record<string, [number, number]> = TOKEN_PRICES; // edit config/pricing.ts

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
  if (!p) return 0; // unknown price: logged with price_known = false (see priceKnown), shown as "unknown"
  return (tokensIn * p[0] + tokensOut * p[1]) / 1_000_000;
}

/** Whether a model has a price in the table (unknown ones are shown as "unknown", not as free). */
export function priceKnown(model: string): boolean {
  const table = prices();
  return Object.keys(table).some((k) => model === k || model.startsWith(k + "-") || model.endsWith("/" + k));
}
