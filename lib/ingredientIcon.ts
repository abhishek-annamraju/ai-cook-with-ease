/**
 * Picks the photo icon for an ingredient from the fixed icon set (public/ing). Never invents one:
 * exact name → best word overlap → the category photo for the ingredient's type.
 */
import { ICONS, type IconEntry } from "@/lib/ingredientIcons";
import { findGlossary } from "@/lib/glossary";
import type { IngredientType } from "@/lib/ingredientTypes";
import type { Ingredient } from "@/lib/types";

/** Spelling variants and common names that the sheets print differently. */
const SYNONYM: Record<string, string> = {
  chili: "chilli", chilie: "chilli", chile: "chilli", chilly: "chilli", mirchi: "chilli", mirch: "chilli",
  asafetida: "asafoetida", hing: "asafoetida", cilantro: "coriander", dhania: "coriander", dhaniya: "coriander",
  jeera: "cumin", rai: "mustard", sarson: "mustard", haldi: "turmeric", adrak: "ginger", lahsun: "garlic", lehsun: "garlic",
  pyaz: "onion", pyaaz: "onion", tamatar: "tomato", aloo: "potato", namak: "salt", cheeni: "sugar", gud: "jaggery", gur: "jaggery",
  kaju: "cashew", moongphali: "peanut", groundnut: "peanut", badam: "almond", elaichi: "cardamom", laung: "clove", dalchini: "cinnamon",
  methi: "fenugreek", kalonji: "nigella", saunf: "fennel", imli: "tamarind", nimbu: "lemon", pudina: "mint", palak: "spinach",
  dahi: "curd", yogurt: "curd", yoghurt: "curd", bhindi: "ladyfinger", okra: "ladyfinger", baingan: "brinjal", eggplant: "brinjal", aubergine: "brinjal",
  shimla: "capsicum", gobi: "cauliflower", matar: "pea", chawal: "rice", atta: "atta", maida: "maida", suji: "sooji", rava: "sooji", semolina: "sooji",
  arhar: "toor", tur: "toor", tuvar: "toor", chickpea: "chana", garbanzo: "chana", prawn: "prawn", shrimp: "prawn", curryleaf: "curry",
};
/** Words that describe, not name, an ingredient. */
const STOP = new Set(["fresh", "chopped", "finely", "roughly", "sliced", "diced", "grated", "minced", "crushed", "cooked", "boiled", "leftover", "soaked", "cooking", "some", "few", "a", "an", "of", "for", "to", "and", "or", "the", "taste", "as", "per", "pinch", "slit", "big", "small", "medium", "large", "piece", "pieces", "inch", "optional", "ka", "ki", "ke", "bhi"]);
/** Describing words that must not be the only thing two names share ("green chilli" ≠ "green peas"). */
const MOD = new Set(["green", "red", "black", "white", "yellow", "brown", "dried", "dry", "whole", "split", "roasted", "raw", "ripe", "sweet", "thin", "thick", "baby", "wild", "mixed", "fried", "salted", "unsalted", "large"]);

function stem(w: string): string {
  w = SYNONYM[w] ?? w;
  if (w.length > 4 && w.endsWith("ies")) w = w.slice(0, -3) + (w === "chilies" ? "li" : "y");
  else if (w.endsWith("leaves")) w = w.slice(0, -6) + "leaf";
  else if (/(oes|ches|shes)$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us")) w = w.slice(0, -1);
  return SYNONYM[w] ?? w;
}
function words(s: string | null | undefined): string[] {
  if (!s) return [];
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .map(stem);
}

interface Indexed { e: IconEntry; names: string[][] }
let INDEX: Indexed[] | null = null;
const EXACT = new Map<string, IconEntry>();
/** Plain generic names → the everyday Indian-kitchen photo (before any sheet's alternative name like "Vermicelli (Rice)"). */
const GENERIC: Record<string, string> = {
  rice: "basmati-rice", dal: "toor-dal", lentil: "masoor-dal", flour: "atta", chilli: "green-chilli", masala: "garam-masala",
  oil: "vegetable-oil", "cooking oil": "vegetable-oil", "refined oil": "vegetable-oil", pepper: "black-pepper", cheese: "cheese",
  noodle: "noodles-egg", bread: "bread-sliced", yeast: "yeast-active-dry", vinegar: "vinegar", stock: "vegetable-stock-cube",
};
function index(): Indexed[] {
  if (INDEX) return INDEX;
  const bySlugMap = new Map(ICONS.map((e) => [e.slug, e]));
  for (const [k, slug] of Object.entries(GENERIC)) { const e = bySlugMap.get(slug); if (e) EXACT.set(words(k).join(" "), e); }
  INDEX = ICONS.map((e) => {
    const names = [words(e.name)];
    if (e.alt) for (const a of e.alt.split(/[,/]| - /)) if (words(a).length) names.push(words(a));
    return { e, names };
  });
  for (const pass of [0, 1])                        // main names first, then the bracketed alternatives
    for (const { e, names } of INDEX)
      for (const n of pass ? names.slice(1) : names.slice(0, 1)) {
        const k = n.join(" ");
        if (k && !EXACT.has(k)) EXACT.set(k, e);
      }
  return INDEX;
}

function score(t: string[], q: string[]): number {
  const T = new Set(t), Q = new Set(q);
  const shared = [...T].filter((w) => Q.has(w));
  if (!shared.some((w) => !MOD.has(w))) return 0;
  return shared.length * 2 - [...T].filter((w) => !Q.has(w)).length - 0.5 * [...Q].filter((w) => !T.has(w)).length;
}

const FALLBACK: Record<IngredientType, string> = {
  grain: "grain", dal: "lentils", veg: "vegetable", fruit: "fruit", meat: "meat-fish", dairy: "dairy", herb: "leafy-herb",
  tadka: "seeds", whole: "seeds", masala: "powder", nut: "almond", sauce: "tomato-puree", oil: "oil", sweet: "sugar", liquid: "liquid", other: "spice-jar",
};
const bySlug = () => new Map(ICONS.map((e) => [e.slug, e]));
let SLUGS: Map<string, IconEntry> | null = null;

/** Best icon for a name (or null when nothing fits well enough). */
export function matchIcon(...names: Array<string | null | undefined>): IconEntry | null {
  const idx = index();
  const queries = names.map(words).filter((q) => q.length);
  let best: IconEntry | null = null, bestScore = 1.4;
  for (const q of queries) {                        // the longest exact name wins ("mustard seeds" over "mustard")
    const hit = EXACT.get(q.join(" "));
    if (hit && 10 + q.length > bestScore) { best = hit; bestScore = 10 + q.length; }
  }
  if (best) return best;
  for (const q of queries)
    for (const { e, names: ns } of idx)
      for (const t of ns) {
        const s = score(t, q) - (e.fallback ? 0.5 : 0);
        if (s > bestScore) { best = e; bestScore = s; }
      }
  return best;
}

export interface IconPick { slug: string; type: IngredientType; matched: boolean }

/** The icon and type for an ingredient: its own name first, then its glossary English name, then its type's category photo. */
export function iconFor(ing: Pick<Ingredient, "name" | "nameEn" | "canonical"> & { group?: IngredientType | null }): IconPick {
  const g = findGlossary(ing.nameEn) ?? findGlossary(ing.name);
  const hit = matchIcon(ing.name, ing.nameEn, ing.canonical, g?.en, g?.canonical);
  const type: IngredientType = ing.group ?? hit?.type ?? "other";
  if (hit) return { slug: hit.slug, type, matched: !hit.fallback };
  SLUGS ??= bySlug();
  return { slug: SLUGS.get(FALLBACK[type])?.slug ?? "spice-jar", type, matched: false };
}

export const iconSrc = (slug: string) => `/ing/${slug}.webp`;
