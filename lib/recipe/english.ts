/**
 * The English view of a recipe (the default language). Creators often speak Hinglish: ingredient names
 * ("pyaaz"), amounts ("swaad anusaar", "bade chammach"), prep ("bareek kati hui") and whole steps
 * ("Subah cooker mein rajma… 6 seeti lagao"). Names already have English from extraction; common words are
 * mapped here for free; whatever is still Hinglish is translated once by the cheap AI (/api/translate, to "en")
 * and cached with the recipe. The creator's word is kept (`nameSaid`) so saying "jeera" still finds cumin.
 * Pure.
 */
import type { Ingredient, Recipe } from "@/lib/types";

// Hindi words that don't occur in English cooking text ("dal", "ghee", "masala", "tadka" are fine in English).
const HINDI = new Set(
  "hai hain mein aur kar karo kare karke karna ko se ka ki ke daal dalo daalo daalkar dalkar lagao lagaye bhuno bhunna bhun thoda thodi thode bareek barik kati kata kate katna hui hua huye hue wala wali wale tak jab phir abhi chammach chamach chhota chhote bada bade katori seeti seetiyan namak paani pani raat bhar subah bhigo bhigoya bhigoye rakho rakhe rakhna aadha sab saath upar neeche jaldi dheema dheemi aanch garam garm tez ubaal ubalne pakao pakaye pakne chalao milao mila jaye jayega taaki lekin agar nahi nahin kuch".split(" "),
);
const words = (t: string) => t.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);

/** True when text reads as Hinglish (or Hindi in Devanagari) rather than English. */
export function looksHinglish(t?: string | null): boolean {
  if (!t) return false;
  if (/[ऀ-ॿ]/.test(t)) return true;
  const w = words(t);
  if (!w.length) return false;
  const hits = w.filter((x) => HINDI.has(x)).length;
  return hits >= 2 || (hits >= 1 && w.length <= 3);
}

/** Free, on-device: common Hinglish amount and prep words → English. Longest phrases first. */
const PHRASES: Array<[RegExp, string]> = [
  // Number words become digits first, so they're protected like any other number (never "lost" in translation).
  [/\bek\b/gi, "1"],
  [/\bdo(?=\s+(?:cham(?:m)?ach|katori|glass|cups?|bade|chhot[ae]|seeti|minute|mint|hari|lal|pyaa?z|tamatar))/gi, "2"],
  [/\bchaa?r(?=\s+(?:cham(?:m)?ach|katori|glass|cups?|seeti|minute|mint|hari|lal))/gi, "4"],
  [/\bteen\b/gi, "3"],
  [/\bpaa?nch\b/gi, "5"],
  [/\bswaa?d\s*anusaa?r\b/gi, "to taste"],
  [/\bzaroorat\s*anusaa?r\b/gi, "as needed"],
  [/\b(ek\s+)?chutki\b/gi, "a pinch"],
  [/\bmutthi\s*bhar\b/gi, "a handful"],
  [/\bthoda\s+sa\b|\bthodi\s+si\b|\bthoda\b|\bthodi\b|\bthode\b/gi, "a little"],
  [/\bbade?\s+cham(m)?ach\b/gi, "tbsp"],
  [/\bchhot[ae]\s+cham(m)?ach\b/gi, "tsp"],
  [/\bcham(m)?ach\b/gi, "spoon"],
  [/\bkatori\b/gi, "bowl"],
  [/\bdedh\b/gi, "1½"],
  [/\bdhai\b/gi, "2½"],
  [/\baadha\b|\badha\b/gi, "half"],
  [/\bbaa?ree?k\s+kat[aei]\s*(hu[aei]|hue|huye)?\b/gi, "finely chopped"],
  [/\bkat[aei]\s*(hu[aei]|hue|huye)\b/gi, "chopped"],
  [/\blamb[aei]\s+kat[aei]\s*(hu[aei]|hue)?\b/gi, "sliced"],
  [/\bbhig[oa]y?[aei]?\s*(hu[aei]|hue)?\b/gi, "soaked"],
  [/\bkaddu\s*kas\s*(kiya\s*hua|ki\s*hui)?\b/gi, "grated"],
  [/\bpis[aei]\s*(hu[aei]|hue)\b/gi, "ground"],
  [/\bkut[aei]\s*(hu[aei]|hue)\b|\bkuchl[aei]\s*(hu[aei]|hue)?\b/gi, "crushed"],
  [/\bchhil[aei]\s*(hu[aei]|hue)\b/gi, "peeled"],
  [/\bubl[aei]\s*(hu[aei]|hue)\b/gi, "boiled"],
  [/\bbaa?ree?k\b/gi, "finely"],
  // Everyday kitchen nouns (dal, ghee, masala, tadka, paneer, roti, garam masala, kasuri methi stay: they are English too).
  [/\bbhun(o|a|na|kar)\b/gi, "sauté"],
  [/\bhara\s+dhaniya\b/gi, "coriander leaves"],
  [/\bdhaniya\s+powder\b/gi, "coriander powder"],
  [/\bsookhi\s+lal\s+mirch\b|\bsukhi\s+lal\s+mirch\b/gi, "dried red chillies"],
  [/\bkashmiri\s+lal\s+mirch\b/gi, "Kashmiri chilli powder"],
  [/\blal\s+mirch\b/gi, "red chilli powder"],
  [/\bhari\s+mirch\b/gi, "green chillies"],
  [/\badrak\s+lehsun(\s+ka)?\s+paste\b/gi, "ginger-garlic paste"],
  [/\btamatar\s+ki\s+puree\b/gi, "tomato puree"],
  [/\bpaa?ni\b/gi, "water"],
  [/\bnamak\b/gi, "salt"],
  [/\bseeti(yan|yaan)?\b|\bsiti\b/gi, "whistles"],
  [/\bkadh?ai\b/gi, "wok"],
  [/\bjeera\b/gi, "cumin"],
  [/\bhaldi\b/gi, "turmeric"],
  [/\bdhaniya\b/gi, "coriander"],
  [/\bpyaa?z\b/gi, "onion"],
  [/\btamatar\b/gi, "tomato"],
  [/\blehsun\b|\blahsun\b/gi, "garlic"],
  [/\badrak\b/gi, "ginger"],
  [/\brajma\b/gi, "kidney beans"],
  [/\bchawal\b/gi, "rice"],
  [/\bmirch\b/gi, "chilli"],
];
export function englishWords(t: string): string {
  let s = t;
  for (const [re, en] of PHRASES) s = s.replace(re, en);
  return s.replace(/\s{2,}/g, " ").trim();
}

/** Translations from the AI, keyed by where they go ("s3.text", "s3.eli5", "i:<id>.prep", "t2.cue", "pa0", "s3.done"). */
export type EnglishMap = Record<string, string>;

/** The texts that still need the AI after the free word map (empty for most English recipes). */
export function needsTranslation(r: Recipe): Array<{ key: string; text: string }> {
  const out: Array<{ key: string; text: string }> = [];
  const push = (key: string, text?: string | null) => {
    const mapped = text ? englishWords(text) : "";
    if (text && looksHinglish(mapped)) out.push({ key, text: mapped }); // the AI gets the word-mapped text (numbers as digits)
  };
  for (const s of r.steps) {
    push(`s${s.idx}.text`, s.text);
    push(`s${s.idx}.eli5`, s.eli5Text);
    push(`s${s.idx}.done`, s.doneness);
    push(`s${s.idx}.ahead`, s.prepAhead);
  }
  for (const i of r.ingredients) push(`i:${i.id}.prep`, i.prep);
  (r.tadka ?? []).forEach((t, n) => {
    push(`t${n}.cue`, t.cue);
    push(`t${n}.name`, t.ingredientId ? null : t.name);
  });
  r.prepAhead.forEach((p, n) => push(`pa${n}`, p));
  push("summary", r.summary);
  return out;
}

/** Applies the English view: names, amounts, prep and any AI translations. The original stays untouched. */
export function toEnglish(r: Recipe, tr: EnglishMap = {}): Recipe {
  const pick = (key: string, text: string | null | undefined): string | null | undefined => {
    if (!text) return text;
    if (tr[key]) return tr[key];
    const w = englishWords(text);
    return w;
  };
  const byId = new Map(r.ingredients.map((i) => [i.id, i]));
  const ingredients: Ingredient[] = r.ingredients.map((i) => {
    // "adrak lehsun ka paste" → "ginger-garlic paste" beats an over-short nameEn ("garlic"); single words use nameEn.
    const mapped = englishWords(i.name);
    const en = mapped !== i.name && mapped.includes(" ") && !looksHinglish(mapped) ? mapped : i.nameEn?.trim() || i.name;
    return {
      ...i,
      name: en,
      nameSaid: i.nameSaid ?? (i.name.toLowerCase() !== en.toLowerCase() ? i.name : null),
      prep: pick(`i:${i.id}.prep`, i.prep) ?? null,
      qtyRaw: i.qtyRaw ? englishWords(i.qtyRaw) : i.qtyRaw,
      unitRaw: i.unitRaw ? englishWords(i.unitRaw) : i.unitRaw,
      // Standard units ("tsp", "katori") are ids the converter needs; only free text ("tamatar ki puree") is mapped.
      unit: i.unit && /\s/.test(i.unit) ? englishWords(i.unit) : i.unit,
    };
  });
  return {
    ...r,
    ingredients,
    summary: pick("summary", r.summary) ?? null,
    steps: r.steps.map((s) => {
      const text = pick(`s${s.idx}.text`, s.text) ?? s.text;
      const eli5 = pick(`s${s.idx}.eli5`, s.eli5Text);
      return {
        ...s,
        text,
        // A Hinglish "simple words" version is no use to an English reader: fall back to the translated step.
        eli5Text: eli5 && !looksHinglish(eli5) ? eli5 : text,
        doneness: pick(`s${s.idx}.done`, s.doneness) ?? null,
        prepAhead: pick(`s${s.idx}.ahead`, s.prepAhead) ?? null,
      };
    }),
    tadka: r.tadka?.map((t, n) => {
      const ing = t.ingredientId ? byId.get(t.ingredientId) : null;
      return { ...t, name: ing?.nameEn?.trim() || pick(`t${n}.name`, t.name) || t.name, cue: pick(`t${n}.cue`, t.cue) ?? t.cue };
    }),
    prepAhead: r.prepAhead.map((p, n) => pick(`pa${n}`, p) ?? p),
    equipment: r.equipment.map((e) => englishWords(e)),
  };
}

/** Share of a phrase that is Hindi (Devanagari, or Hindi words in Latin letters): 0–1. */
export function hindiShare(t: string): number {
  if (/[ऀ-ॿ]/.test(t)) {
    const all = t.trim().split(/\s+/).filter(Boolean);
    return all.length ? all.filter((w) => /[ऀ-ॿ]/.test(w)).length / all.length : 0;
  }
  const w = words(t);
  return w.length ? w.filter((x) => HINDI.has(x)).length / w.length : 0;
}
