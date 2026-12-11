/**
 * When the creator never says how much (garnish, salt, a squeeze of lemon), show a typical amount instead of
 * "amount?" — clearly marked as an estimate (≈, "Not stated — a typical amount"). Pure.
 */
const TYPICAL: Array<[RegExp, string]> = [
  [/coriander leaves|cilantro|hara dhaniya|dhania patta|dhaniya patta|mint|pudina|parsley|spring onion greens/i, "a small handful"],
  [/curry leaves|kadi patta|kadhi patta|kari patta/i, "a sprig"],
  [/\bsalt\b|namak/i, "to taste"],
  [/lemon|lime|nimbu/i, "½ lemon"],
  [/kasuri methi|dried fenugreek/i, "1 tsp"],
  [/garam masala/i, "½ tsp"],
  [/green chill|hari mirch/i, "1–2"],
  [/\bsugar\b|cheeni|chini/i, "a pinch"],
  [/\bhing\b|asafoetida/i, "a pinch"],
  [/\bwater\b|paani|pani/i, "as needed"],
  [/\boil\b|\btel\b|ghee|butter/i, "as needed"],
  [/ginger|adrak|garlic|lehsun|lahsun/i, "1 tsp"],
  [/cream|malai/i, "2 tbsp"],
];

/** A typical amount for an ingredient whose amount wasn't stated ("a small handful"), or "as needed". */
export function typicalAmount(ing: { name: string; nameEn?: string | null; canonical?: string | null }): string {
  const key = `${ing.name} ${ing.nameEn ?? ""} ${ing.canonical ?? ""}`;
  return TYPICAL.find(([re]) => re.test(key))?.[1] ?? "as needed";
}
