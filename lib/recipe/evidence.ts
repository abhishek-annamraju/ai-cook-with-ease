/**
 * Is an amount the model tagged "creator said" / "on screen" actually backed by something we can read?
 * Backed = the number appears in the model's own quote for that ingredient, or near the ingredient's name in the
 * creator's words (description, captions, page or pasted text). If not, the amount is shown as an estimate (≈):
 * the number stays, only the claim "the creator said it" goes. Honesty over hallucination. Pure.
 */

/** Ways a cook writes or says an amount, by value ("1/2" = "half" = "aadha" = "आधा"). */
const SPELLINGS: Record<string, string[]> = {
  "0.25": ["1/4", "¼", "quarter", "pav", "पाव"],
  "0.5": ["1/2", "½", "half", "aadha", "adha", "aadhi", "आधा", "आधी"],
  "0.75": ["3/4", "¾", "three quarter", "three-quarter", "paun", "पौन"],
  "1": ["one", "ek", "एक"],
  "1.5": ["1.5", "1 1/2", "1½", "one and a half", "dedh", "डेढ़", "डेढ"],
  "2": ["two", "do", "दो"],
  "2.5": ["2.5", "2 1/2", "2½", "two and a half", "dhai", "ढाई"],
  "3": ["three", "teen", "तीन"],
  "4": ["four", "char", "chaar", "चार"],
  "5": ["five", "paanch", "panch", "पांच", "पाँच"],
  "6": ["six", "chhe", "chhah", "छह", "छः"],
  "7": ["seven", "saat", "सात"],
  "8": ["eight", "aath", "आठ"],
  "9": ["nine", "nau", "नौ"],
  "10": ["ten", "das", "दस"],
  "12": ["twelve", "barah", "बारह"],
  "15": ["fifteen", "pandrah", "पंद्रह"],
  "20": ["twenty", "bees", "बीस"],
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A regex that finds the amount `value` written any usual way ("2", "two", "do", "दो"; "1/2", "half", "आधा"). */
export function amountPattern(value: number): RegExp {
  const key = String(Math.round(value * 100) / 100);
  const words = SPELLINGS[key] ?? [];
  const digits = Number.isInteger(value) ? [String(value)] : [String(value), String(value).replace(/^0\./, ".")];
  const alts = [...digits.map((d) => `(?<![\\d./])${esc(d)}(?![\\d/])`), ...words.map((w) => (/^[\x00-\x7f]+$/.test(w) ? `\\b${esc(w)}\\b` : esc(w)))];
  // "a teaspoon", "an inch": the article is a 1 only right before a measure.
  if (value === 1) alts.push("\\ban?\\s+(?:tsp|teaspoon|tbsp|tablespoon|cup|katori|inch|pinch|glass|bowl)");
  return new RegExp(alts.join("|"), "i");
}

/** True when the amount is in the quote, or within `window` characters of any of the ingredient's names in `text`. */
export function amountBacked(opts: { value: number; names: Array<string | null | undefined>; quote?: string | null; text?: string | null; window?: number }): boolean {
  const re = amountPattern(opts.value);
  if (opts.quote && re.test(opts.quote)) return true;
  const text = opts.text ?? "";
  if (!text) return false;
  const w = opts.window ?? 50;
  const lower = text.toLowerCase();
  for (const raw of opts.names) {
    const name = raw?.trim().toLowerCase();
    if (!name || name.length < 2) continue;
    let at = lower.indexOf(name);
    while (at >= 0) {
      // Only the clause the name is in ("Salt – 1 tsp", "add 1 tsp salt"): never borrow the amount of the next line,
      // sentence or list item. Boundaries: line breaks, . ! ? । ; , (a decimal point "1.5" isn't one).
      const before = text.slice(Math.max(0, at - w), at);
      const after = text.slice(at + name.length, at + name.length + w);
      const cutBefore = Math.max(...[...before.matchAll(/[\n!?।;,]|\.(?!\d)/g)].map((x) => (x.index ?? -1) + 1), 0);
      const endAfter = after.search(/[\n!?।;,]|\.(?!\d)/);
      const seg = before.slice(cutBefore) + text.slice(at, at + name.length) + (endAfter === -1 ? after : after.slice(0, endAfter));
      if (re.test(seg)) return true;
      at = lower.indexOf(name, at + name.length);
    }
  }
  return false;
}
