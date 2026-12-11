/**
 * Text as it should be spoken, and in pieces a speech engine plays smoothly. Pure.
 * - English: "½ tsp" → "half a teaspoon", "1–2 tbsp" → "1 to 2 tablespoons", "≈", "✓" and "×" dropped or read.
 * - Pieces: one sentence at a time (long ones split at commas). Chrome cuts off or stutters on long utterances.
 */
const FRACTIONS: Record<string, string> = { "½": "half", "¼": "a quarter", "¾": "three quarters", "⅓": "a third", "⅔": "two thirds", "⅛": "an eighth" };

export function speakable(text: string, lang: "en" | "hi" | "hinglish" = "en"): string {
  let s = text.replace(/[⟦⟧*_#✓≈]/g, "").replace(/\s*·\s*/g, ", ");
  s = s.replace(/(\d+)\s*[–-]\s*(\d+)/g, "$1 to $2");
  s = s.replace(/\b1\/(8|16|32)\s*(tsp|teaspoons?)?\s*/gi, "a pinch of "); // "1/16 tsp hing" → "a pinch of hing"
  const MIXED: Record<string, string> = { "½": "a half", "¼": "a quarter", "¾": "three quarters", "⅓": "a third", "⅔": "two thirds", "⅛": "an eighth" };
  s = s.replace(/(\d)\s?([½¼¾⅓⅔⅛])/g, (_, d, f) => `${d} and ${MIXED[f]}`); // "1½" → "1 and a half"
  s = s.replace(/[½¼¾⅓⅔⅛]/g, (f) => FRACTIONS[f]);
  s = s.replace(/\b(\d+)\/(\d+)\b/g, (_, a, b) => (a === "1" && b === "2" ? "half" : `${a} over ${b}`));
  if (lang !== "hi") {
    s = s
      .replace(/\btbsp\b/gi, (m, o, str) => (/\b(1|one|a|half|a quarter|a third)\s*$/i.test(str.slice(0, o)) ? "tablespoon" : "tablespoons"))
      .replace(/\btsp\b/gi, (m, o, str) => (/\b(1|one|a|half|a quarter|a third)\s*$/i.test(str.slice(0, o)) ? "teaspoon" : "teaspoons"))
      .replace(/\bg\b(?=[\s,.]|$)/g, "grams")
      .replace(/\bml\b/gi, "millilitres")
      .replace(/\bkg\b/gi, "kilos")
      .replace(/\bkatoris\b/gi, lang === "en" ? "bowls" : "katoris")
      .replace(/\bkatori\b/gi, lang === "en" ? "bowl" : "katori")
      .replace(/\bmin\b/gi, "minutes")
      .replace(/×\s*(\d)/g, "times $1")
      .replace(/(?<!and a )\bhalf (teaspoon|tablespoon|cup|katori)\b/gi, "half a $1")
      // "two thirds cups" → "two thirds of a cup"
      .replace(/\b(two thirds|three quarters|a quarter|a third|an eighth) (cup|teaspoon|tablespoon|bowl|katori)s?\b/gi, "$1 of a $2")
      .replace(/\b(a small handful|a handful|a pinch|a sprig|a little)\s+(?!of\b)(?=[a-z])/gi, "$1 of ")
      // "to taste salt" → "salt, to taste" (vague amounts read after the ingredient)
      .replace(/\b(to taste|as needed|as required) ([a-z][a-z -]*?)(?=[,.;]|$)/gi, "$2, $1");
  }
  return s.replace(/\s{2,}/g, " ").trim();
}

export function speechChunks(text: string, max = 160): string[] {
  const sentences = text.match(/[^.!?।]+[.!?।]*/g)?.map((x) => x.trim()).filter(Boolean) ?? [text];
  const out: string[] = [];
  for (const s of sentences) {
    if (s.length <= max) {
      out.push(s);
      continue;
    }
    let cur = "";
    for (const part of s.split(/(?<=[,;:])\s+/)) {
      if ((cur + " " + part).trim().length > max && cur) {
        out.push(cur.trim());
        cur = part;
      } else cur = `${cur} ${part}`;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}
