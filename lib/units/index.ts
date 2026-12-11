/**
 * The AI extracts words; this code handles numbers.
 * Converts qty_raw/unit_raw (exactly as said: "dedh katori", "2 chammach", "andaaz se") into numbers
 * using the versioned tables in /data. If there's no density, we don't convert to grams — we keep the
 * volume and say so.
 */
import unitsData from "@/data/units.json";
import densities from "@/data/densities.json";
import vagueData from "@/data/vague.json";
import { findGlossary } from "@/lib/glossary";
import type { Ingredient, QtySource } from "@/lib/types";

type UnitDef = { kind: "volume" | "mass" | "count"; toBase: number; range?: number[]; indian?: boolean; aliases: string[]; note?: string };
const UNITS = unitsData.units as Record<string, UnitDef>;

const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const UNICODE_FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125, "⅕": 0.2 };

/** Hindi/Hinglish number words, including the fractional ones every Indian kitchen uses. */
const NUMBER_WORDS: Record<string, number> = {
  aadha: 0.5, aadhi: 0.5, adha: 0.5, adhi: 0.5, half: 0.5, "आधा": 0.5, "आधी": 0.5,
  paune: -0.25, // "paune do" = 1.75 (handled specially)
  sawa: 0.25, sava: 0.25, "सवा": 0.25, // "sawa ek" = 1.25 (handled specially)
  dedh: 1.5, derh: 1.5, "डेढ़": 1.5,
  dhai: 2.5, dhaai: 2.5, "ढाई": 2.5,
  ek: 1, one: 1, a: 1, an: 1, "एक": 1,
  do: 2, two: 2, "दो": 2,
  teen: 3, three: 3, "तीन": 3,
  char: 4, chaar: 4, four: 4, "चार": 4,
  paanch: 5, panch: 5, five: 5, "पांच": 5, "पाँच": 5,
  chhe: 6, che: 6, six: 6, "छह": 6,
  saat: 7, seven: 7, "सात": 7,
  aath: 8, eight: 8, "आठ": 8,
  nau: 9, nine: 9, "नौ": 9,
  das: 10, ten: 10, "दस": 10,
  quarter: 0.25,
};

export function normaliseDigits(s: string): string {
  return s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

export interface ParsedQty {
  value: number | null;
  range: [number, number] | null;
}

/** Parses "1", "1.5", "1 1/2", "½", "1-2", "2 to 3", "dedh", "sawa do", "paune teen", "ek", "१". */
export function parseQuantity(raw: string | null | undefined): ParsedQty {
  if (!raw) return { value: null, range: null };
  let s = normaliseDigits(String(raw).toLowerCase().trim());
  for (const [ch, v] of Object.entries(UNICODE_FRACTIONS)) s = s.replace(new RegExp(`(\\d)?\\s*${ch}`, "g"), (_, d) => String((d ? Number(d) : 0) + v));

  // ranges: "1-2", "1 to 2", "2–3", "1 se 2"
  const rangeMatch = s.match(/^(.+?)\s*(?:-|–|—|to|or|se|ya)\s*(.+)$/);
  if (rangeMatch) {
    const a = parseQuantity(rangeMatch[1]).value;
    const b = parseQuantity(rangeMatch[2]).value;
    if (a != null && b != null && b >= a) return { value: (a + b) / 2, range: [a, b] };
  }

  // "sawa do" (2.25), "paune teen" (2.75)
  const words = s.split(/\s+/);
  if (words.length === 2 && ["sawa", "sava", "सवा", "paune", "पौने"].includes(words[0])) {
    const base = NUMBER_WORDS[words[1]] ?? Number(words[1]);
    if (Number.isFinite(base)) return { value: words[0].startsWith("p") || words[0] === "पौने" ? base - 0.25 : base + 0.25, range: null };
  }
  if (words.length === 1 && NUMBER_WORDS[s] != null && NUMBER_WORDS[s] > 0) return { value: NUMBER_WORDS[s], range: null };

  // "1 1/2", "1/2", "1.5"
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return { value: Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]), range: null };
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac && Number(frac[2]) !== 0) return { value: Number(frac[1]) / Number(frac[2]), range: null };
  const num = s.match(/^\d+(?:\.\d+)?$/);
  if (num) return { value: Number(s), range: null };
  return { value: null, range: null };
}

const ALIAS_INDEX: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const [key, def] of Object.entries(UNITS)) for (const a of def.aliases) m.set(a.toLowerCase(), key);
  return m;
})();

/** Resolves "bada chammach" → tbsp, "katori" → katori, "grams" → g. Case-sensitive "T"/"t" handled. */
export function resolveUnit(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const r = raw.trim();
  if (r === "T") return "tbsp";
  if (r === "t") return "tsp";
  const s = normaliseDigits(r.toLowerCase())
    .replace(/[.\s]+$/, "")
    // "bade/badi chammach" → "bada chammach", "chhote/choti" → "chhota"
    .replace(/^(bad[aei]|bar[aei])\s+/, "bada ")
    .replace(/^(chh?ot[aei])\s+/, "chhota ");
  if (ALIAS_INDEX.has(s)) return ALIAS_INDEX.get(s)!;
  if (/^(small|medium|large|big|bada|chhota|whole)$/.test(s)) return "piece"; // "1 medium onion"
  const singular = s.replace(/(es|s)$/, "");
  if (ALIAS_INDEX.has(singular)) return ALIAS_INDEX.get(singular)!;
  return null;
}

export function unitDef(unit: string): UnitDef | undefined {
  return UNITS[unit];
}

export interface VagueMatch {
  key: string;
  meaning: string;
  typical?: { qty: number; unit: string };
  withoutQuantity: boolean;
}

export function matchVague(text: string | null | undefined): VagueMatch | null {
  if (!text) return null;
  const s = text.toLowerCase().trim();
  for (const e of vagueData.entries as Array<{ key: string; phrases: string[]; meaning: string; typical?: { qty: number; unit: string }; without_quantity?: boolean }>) {
    if (e.phrases.some((p) => s === p.toLowerCase() || s.includes(p.toLowerCase()))) {
      return { key: e.key, meaning: e.meaning, typical: e.typical, withoutQuantity: Boolean(e.without_quantity) };
    }
  }
  return null;
}

export function densityFor(canonicalOrName: string): { gPerMl: number; source: string } | null {
  const g = findGlossary(canonicalOrName);
  const key = g?.density ?? canonicalOrName.toLowerCase();
  const d = (densities.entries as Record<string, { gPerMl: number; source: string }>)[key];
  return d ?? null;
}

/** Converts a quantity in a volume unit to millilitres. */
export function toMl(qty: number, unit: string): number | null {
  const d = UNITS[unit];
  return d && d.kind === "volume" ? qty * d.toBase : null;
}

export function toGrams(qty: number, unit: string, ingredient: string): number | null {
  const d = UNITS[unit];
  if (!d) return null;
  if (d.kind === "mass") return qty * d.toBase;
  if (d.kind === "volume") {
    const dens = densityFor(ingredient);
    return dens ? qty * d.toBase * dens.gPerMl : null;
  }
  return null;
}

export interface Normalised {
  qty: number | null;
  unit: string | null;
  qtyRange: [number, number] | null;
  grams: number | null;
  source: QtySource;
  note: string | null;
  gap: string | null;
}

/**
 * Turns what the AI heard into numbers. `aiSource` is what the AI claimed (creator_said / on_screen /
 * ai_estimated / unknown); we keep it unless code had to step in (vague measure, indian unit).
 */
export function normaliseQuantity(input: {
  qtyRaw?: string | null;
  unitRaw?: string | null;
  name: string;
  aiSource: QtySource;
  aiRange?: [number, number] | null;
}): Normalised {
  const { qtyRaw, unitRaw } = splitQtyUnit(input.qtyRaw, input.unitRaw);
  const { name, aiSource } = input;
  const combined = [qtyRaw, unitRaw].filter(Boolean).join(" ").trim();
  const base: Normalised = { qty: null, unit: null, qtyRange: null, grams: null, source: aiSource, note: null, gap: null };

  // 1) A "by eye" measure? (chutki, andaaz se, to taste)
  const vague = matchVague(combined) ?? matchVague(unitRaw) ?? matchVague(qtyRaw);
  const parsed = parseQuantity(qtyRaw);
  if (vague && parsed.value == null) {
    if (vague.withoutQuantity) {
      return { ...base, source: aiSource === "ai_estimated" ? "ai_estimated" : "estimated_vague", note: `“${combined}” — ${vague.meaning}.` };
    }
    const t = vague.typical!;
    return {
      ...base,
      qty: t.qty,
      unit: t.unit,
      source: "estimated_vague",
      grams: toGrams(t.qty, t.unit, name),
      note: `“${combined}” usually means ${vague.meaning} (about ${formatQty(t.qty)} ${t.unit}).`,
    };
  }

  if (parsed.value == null) {
    const unit = resolveUnit(unitRaw) ?? unitRaw ?? null;
    if (aiSource === "ai_estimated" && input.aiRange) {
      return { ...base, qty: (input.aiRange[0] + input.aiRange[1]) / 2, qtyRange: input.aiRange, unit, source: "ai_estimated" };
    }
    // No amount at all: never "the creator said" — the screen would show a typical amount under a ✓ creator label.
    // Only words the creator really used ("thoda sa", "as much as fits") keep their creator tag.
    return { ...base, unit, source: (aiSource === "creator_said" || aiSource === "on_screen") && combined ? aiSource : "unknown", gap: `Quantity of ${name} wasn't stated.` };
  }

  const unit = resolveUnit(unitRaw) ?? (unitRaw ? null : "piece");
  if (!unit) {
    // A number with a unit we don't know — keep the words, don't guess.
    return { ...base, qty: parsed.value, qtyRange: parsed.range, unit: unitRaw ?? null, note: `We kept “${unitRaw}” as said.` };
  }

  const def = UNITS[unit];
  let note: string | null = null;
  let range = parsed.range;
  if (def.indian && def.range && def.kind === "volume") {
    note = `A ${unit} varies by home (${def.range[0]}–${def.range[1]} ml); we used ${def.toBase} ml.`;
  }
  if (aiSource === "ai_estimated" && !range && input.aiRange) range = input.aiRange;
  return {
    qty: parsed.value,
    unit,
    qtyRange: range,
    grams: toGrams(parsed.value, unit, name),
    source: aiSource,
    note,
    gap: null,
  };
}

/**
 * Models often pack the unit (and even the ingredient) into the quantity: "2 bade chammach", "ek cup paani".
 * Split the leading number off and treat what follows as the unit when we recognise it.
 */
export function splitQtyUnit(qtyRaw?: string | null, unitRaw?: string | null): { qtyRaw: string | null; unitRaw: string | null } {
  let q = qtyRaw?.trim() || null;
  let u = unitRaw?.trim() || null;
  if (!q) return { qtyRaw: q, unitRaw: u };
  if (u && q.toLowerCase() !== u.toLowerCase() && q.toLowerCase().includes(u.toLowerCase())) {
    q = q.replace(new RegExp(u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " ").replace(/\s+/g, " ").trim() || q;
  }
  if (parseQuantity(q).value != null || matchVague(q)) return { qtyRaw: q, unitRaw: u };
  const words = q.split(/\s+/);
  for (let k = words.length - 1; k >= 1; k--) {
    const head = words.slice(0, k).join(" ");
    if (parseQuantity(head).value == null) continue;
    const rest = words.slice(k);
    if (!u) {
      for (let j = rest.length; j >= 1; j--) {
        const cand = rest.slice(0, j).join(" ");
        if (resolveUnit(cand)) {
          u = cand;
          break;
        }
      }
    }
    return { qtyRaw: head, unitRaw: u };
  }
  return { qtyRaw: q, unitRaw: u };
}

/** Nice fractions for display: 0.5 → "½", 1.25 → "1¼", 0.3333 → "⅓". */
export function formatQty(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "";
  if (n >= 10) return String(Math.round(n));
  if (n > 0 && n < 0.1) return "1/16";
  const whole = Math.floor(n + 1e-9);
  const frac = n - whole;
  const table: Array<[number, string]> = [[0, ""], [0.125, "⅛"], [0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"], [1, ""]];
  let best = table[0];
  for (const t of table) if (Math.abs(frac - t[0]) < Math.abs(frac - best[0])) best = t;
  if (Math.abs(frac - best[0]) > 0.07) return String(Math.round(n * 10) / 10);
  const w = best[0] === 1 ? whole + 1 : whole;
  if (w === 0) return best[1] || "0";
  return `${w}${best[1]}`;
}

export function unitLabel(unit: string | null | undefined, qty?: number | null): string {
  if (!unit) return "";
  if (unit === "piece") return "";
  const plural = qty != null && qty > 1;
  const labels: Record<string, [string, string]> = {
    tsp: ["tsp", "tsp"], tbsp: ["tbsp", "tbsp"], cup: ["cup", "cups"], katori: ["katori", "katoris"], glass: ["glass", "glasses"],
    chammach: ["spoon", "spoons"], clove: ["clove", "cloves"], inch: ["inch", "inches"], sprig: ["sprig", "sprigs"], leaf: ["leaf", "leaves"],
    whistle: ["whistle", "whistles"], paav: ["paav", "paav"],
  };
  const l = labels[unit];
  return l ? (plural ? l[1] : l[0]) : unit;
}

export type MeasureSystem = "indian" | "metric" | "us";

/** Shows a quantity in the user's preferred system. Never invents a conversion without a density. */
export function displayQuantity(
  ing: Pick<Ingredient, "qty" | "unit" | "qtyRange" | "canonical" | "nameEn">,
  factor = 1,
  system: MeasureSystem = "indian",
): string {
  if (ing.qty == null) return "";
  const q = ing.qty * factor;
  const range = ing.qtyRange ? ([ing.qtyRange[0] * factor, ing.qtyRange[1] * factor] as [number, number]) : null;
  const unit = ing.unit ?? "";
  const def = UNITS[unit];
  const fmt = (v: number, u: string) => `${formatQty(v)}${u ? " " + unitLabel(u, v) : ""}`.trim();
  const fmtRange = (u: string) => (range ? `${formatQty(range[0])}–${formatQty(range[1])}${u ? " " + unitLabel(u, range[1]) : ""}` : fmt(q, u));

  if (!def || system === "indian" || def.kind === "count") return fmtRange(unit);
  if (system === "metric") {
    if (def.kind === "mass") return q * def.toBase >= 1000 ? `${formatQty((q * def.toBase) / 1000)} kg` : `${Math.round(q * def.toBase)} g`;
    if (unit === "tsp" || unit === "tbsp") return fmtRange(unit); // spoons are universal
    const g = toGrams(q, unit, ing.canonical || ing.nameEn);
    if (g != null && g >= 20) return `${Math.round(g / 5) * 5} g`;
    return `${Math.round((q * def.toBase) / 5) * 5} ml`;
  }
  // US
  if (def.kind === "mass") {
    const oz = (q * def.toBase) / 28.35;
    return oz >= 16 ? `${formatQty(oz / 16)} lb` : `${formatQty(oz)} oz`;
  }
  if (unit === "tsp" || unit === "tbsp" || unit === "cup") return fmtRange(unit);
  const ml = q * def.toBase;
  if (ml < 15) return `${formatQty(ml / 4.93)} tsp`;
  if (ml < 60) return `${formatQty(ml / 14.79)} tbsp`;
  return `${formatQty(ml / 240)} cups`;
}

export const cToF = (c: number) => Math.round((c * 9) / 5 + 32);
export const fToC = (f: number) => Math.round(((f - 32) * 5) / 9);

/** Replaces temperatures in free text with the other scale alongside: "180°C" → "180°C (356°F)". */
export function annotateTemperatures(text: string): string {
  return text.replace(/(\d{2,3})\s*°?\s*(C|F)\b(?!\s*\()/g, (m, n, scale) => {
    const v = Number(n);
    return scale === "C" ? `${m} (${cToF(v)}°F)` : `${m} (${fToC(v)}°C)`;
  });
}

/** Servings scaler: quantities scale linearly; counts round sensibly; whistles and timers do not scale. */
export function scaleFactor(originalServings: number | null | undefined, wanted: number): number {
  if (!originalServings || originalServings <= 0 || wanted <= 0) return 1;
  return wanted / originalServings;
}
