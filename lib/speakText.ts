/**
 * Text as it should be spoken, and in pieces a speech engine plays smoothly. Pure.
 * - English: "½ tsp" → "half a teaspoon", "1–2 tbsp" → "1 to 2 tablespoons", "≈", "✓" and "×" dropped or read.
 * - Pieces: one sentence at a time (long ones split at commas). Chrome cuts off or stutters on long utterances.
 */
const FRACTIONS: Record<string, string> = { "½": "half", "¼": "a quarter", "¾": "three quarters", "⅓": "a third", "⅔": "two thirds", "⅛": "an eighth" };

export function speakable(text: string, lang: "en" | "hi" | "hinglish" = "en"): string {
  let s = text.replace(/[⟦⟧*_#✓≈]/g, "").replace(/\s*·\s*/g, ", ");
  s = s.replace(/(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/g, "$1 to $2");
  s = s.replace(/\b1\/(8|16|32)\s*(tsp|teaspoons?)?\s*/gi, "a pinch of "); // "1/16 tsp hing" → "a pinch of hing"
  // Decimals said as words: a Hindi voice reads "1.5" badly ("…paanch"). English: "1 and a half";
  // Hinglish/Hindi: dedh, dhai, saadhe teen, aadha, sawa, paune — how cooks say it.
  const hindiStyle = lang !== "en";
  s = s.replace(/\b(\d+)\.(25|5|50|75)\b/g, (_, whole: string, frac: string) => {
    const n = Number(whole);
    const f = frac.startsWith("5") ? 0.5 : frac === "25" ? 0.25 : 0.75;
    if (hindiStyle) {
      if (f === 0.5) return n === 0 ? "aadha" : n === 1 ? "dedh" : n === 2 ? "dhai" : `saadhe ${n}`;
      if (f === 0.25) return n === 0 ? "pav" : `sawa ${n}`;
      return `paune ${n + 1}`;
    }
    if (n === 0) return f === 0.5 ? "half" : f === 0.25 ? "a quarter" : "three quarters";
    return `${n} and ${f === 0.5 ? "a half" : f === 0.25 ? "a quarter" : "three quarters"}`;
  });
  s = s.replace(/\b(\d+)\.(\d+)\b/g, hindiStyle ? "$1 point $2" : "$1 point $2");
  const MIXED: Record<string, string> = { "½": "a half", "¼": "a quarter", "¾": "three quarters", "⅓": "a third", "⅔": "two thirds", "⅛": "an eighth" };
  if (hindiStyle) {
    s = s.replace(/\b(\d)\s?½/g, (_, d) => (d === "1" ? "dedh" : d === "2" ? "dhai" : `saadhe ${d}`)).replace(/(^|[^\d])½/g, "$1aadha");
  }
  s = s.replace(/(\d)\s?([½¼¾⅓⅔⅛])/g, (_, d, f) => `${d} and ${MIXED[f]}`); // "1½" → "1 and a half"
  s = s.replace(/[½¼¾⅓⅔⅛]/g, (f) => FRACTIONS[f]);
  // Written fractions ("1/4 tsp", "1 1/2 cups"): said the way a cook says them, never "1 over 4".
  const WORD: Record<string, [string, string]> = { "1/2": ["half", "aadha"], "1/4": ["a quarter", "pav"], "3/4": ["three quarters", "paun"], "1/3": ["a third", "ek tihai"], "2/3": ["two thirds", "do tihai"] };
  s = s.replace(/\b(\d+) (1\/2|1\/4|3\/4)\b/g, (_, whole: string, f: string) => {
    const n = Number(whole);
    if (hindiStyle) return f === "1/2" ? (n === 1 ? "dedh" : n === 2 ? "dhai" : `saadhe ${n}`) : f === "1/4" ? `sawa ${n}` : `paune ${n + 1}`;
    return `${n} and ${f === "1/2" ? "a half" : f === "1/4" ? "a quarter" : "three quarters"}`;
  });
  s = s.replace(/\b(\d+)\/(\d+)\b/g, (m: string, a: string, b: string) => WORD[m]?.[hindiStyle ? 1 : 0] ?? `${a} over ${b}`);
  // Singular after "1", "a", "half" — but "1 and a half tablespoons"; Hinglish never pluralises ("dedh tablespoon").
  const one = (before: string) => hindiStyle || (/\b(1|one|a|half|a quarter|a third)\s*$/i.test(before) && !/\band (a half|a quarter|three quarters)\s*$/i.test(before));
  if (lang !== "hi") {
    s = s
      .replace(/\btbsp\b/gi, (m, o, str) => (one(str.slice(0, o)) ? "tablespoon" : "tablespoons"))
      .replace(/\btsp\b/gi, (m, o, str) => (one(str.slice(0, o)) ? "teaspoon" : "teaspoons"))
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
  } else {
    // Hindi voice: amounts and spoons in Hindi ("आधा छोटा चम्मच"), not letters it spells out ("t-s-p").
    const HI: Array<[RegExp, string]> = [
      [/\btbsp\b|\btablespoons?\b/gi, "बड़ा चम्मच"],
      [/\btsp\b|\bteaspoons?\b/gi, "छोटा चम्मच"],
      [/\bcups?\b/gi, "कप"],
      [/\bkatoris?\b/gi, "कटोरी"],
      [/\bpinch\b/gi, "चुटकी"],
      [/\bmin(ute)?s?\b/gi, "मिनट"],
      [/\bhalf\b|\baadha\b/gi, "आधा"],
      [/\bdedh\b/gi, "डेढ़"],
      [/\bdhai\b/gi, "ढाई"],
      [/\bsaadhe\b/gi, "साढ़े"],
      [/\bsawa\b/gi, "सवा"],
      [/\bpaune\b/gi, "पौने"],
      [/\bpav\b/gi, "पाव"],
      [/\bpaun\b/gi, "पौन"],
      [/\bgrams?\b|\bg\b(?=[\s,.]|$)/g, "ग्राम"],
    ];
    for (const [re, word] of HI) s = s.replace(re, word);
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
