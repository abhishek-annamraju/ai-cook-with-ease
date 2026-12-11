/**
 * Matching the app's output to the golden set: ingredient names (synonyms, Hindi, aliases, components) and steps
 * (keywords, in order). Deterministic and pure; unit-tested in match.test.ts.
 */
import type { GoldenIngredient, GoldenStep } from "@/eval/golden/schema";
import type { Ingredient, Recipe, Step } from "@/lib/types";

/** Word-level synonyms: Hindi/Hinglish → one English word, and spelling variants. */
const SYN: Record<string, string> = {
  jeera: "cumin", rai: "mustard", sarson: "mustard", haldi: "turmeric", hing: "asafoetida", asafetida: "asafoetida",
  suji: "rava", sooji: "rava", semolina: "rava", dhaniya: "coriander", dhania: "coriander", kothimeera: "coriander",
  matar: "pea", aloo: "potato", adrak: "ginger", lahsun: "garlic", lehsun: "garlic", elaichi: "cardamom", imli: "tamarind",
  gur: "jaggery", pudina: "mint", nimbu: "lemon", pyaz: "onion", pyaaz: "onion", tamatar: "tomato", gajar: "carrot",
  chili: "chilli", chile: "chilli", chilly: "chilli", mirch: "chilli", mirchi: "chilli", atta: "wheat", namak: "salt", cheeni: "sugar",
  ghee: "ghee", tel: "oil", pani: "water", kasoori: "kasuri", ajwain: "ajwain", carom: "ajwain", besan: "gram", maida: "maida",
  arhar: "toor", tur: "toor", tuvar: "toor", pigeon: "toor",
};
/** Multi-word phrases first ("kadi patta" → "curry leaf", "hara dhaniya" → "coriander leaf"). */
const PHRASES: Array<[RegExp, string]> = [
  [/\bkad(h)?i ?patt?a\b/g, "curry leaf"],
  [/\bhara dhan(i)?ya\b/g, "coriander leaf"],
  [/\bcoriander leaves?\b/g, "coriander leaf"],
  [/\bcilantro\b/g, "coriander leaf"],
  [/\btej ?patta\b/g, "bay leaf"],
  [/\bbadi elaichi\b/g, "black cardamom"],
  [/\bkasuri methi\b|\bdried fenugreek leaves?\b/g, "kasuri methi"],
  [/\blal mirch\b/g, "red chilli"],
  [/\bhari mirch\b/g, "green chilli"],
  [/\bflattened rice\b/g, "poha"],
];
const STOP = new Set(["fresh", "chopped", "finely", "sliced", "grated", "crushed", "whole", "thick", "thin", "the", "a", "of", "for", "and", "or", "some", "few", "salty", "hot", "cold", "split", "yellow", "small", "big", "large", "to", "taste"]);

const stem = (w: string) => {
  w = SYN[w] ?? w;
  if (w.endsWith("ies") && w.length > 4) w = w.slice(0, -3) + "y";
  else if (w.endsWith("leaves")) w = w.slice(0, -6) + "leaf";
  else if (/(oes|ches)$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return SYN[w] ?? w;
};

export function tokens(s: string | null | undefined): string[] {
  if (!s) return [];
  let t = s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\(.*?\)/g, " ");
  for (const [re, to] of PHRASES) t = t.replace(re, to);
  const out = t.replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)).map(stem);
  // "mustard seeds" is just mustard ("rai"), "cumin seeds" just cumin ("jeera"): a trailing "seed" isn't the name.
  return out.length > 1 && out[out.length - 1] === "seed" ? out.slice(0, -1) : out;
}

/** Same thing if one name's words are all in the other AND they end in the same head noun ("chilli powder" ≠ "green chilli"). */
export function sameName(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = tokens(a), y = tokens(b);
  if (!x.length || !y.length) return false;
  if (x.join(" ") === y.join(" ")) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.every((w) => long.includes(w)) && short[short.length - 1] === long[long.length - 1];
}

const goldNames = (g: GoldenIngredient) => [g.name, g.hindi, ...(g.aliases ?? [])].filter(Boolean) as string[];
const appNames = (i: Pick<Ingredient, "name" | "nameEn" | "canonical">) => [i.name, i.nameEn, i.canonical].filter(Boolean) as string[];
export const ingredientMatches = (g: GoldenIngredient, i: Pick<Ingredient, "name" | "nameEn" | "canonical">) => goldNames(g).some((gn) => appNames(i).some((an) => sameName(gn, an)));

/**
 * A looser "maybe the same thing" for the review list (never counted as a match): spelling variants ("kadhi pata"),
 * or one name inside the other without the same head noun ("coriander" vs "coriander leaves").
 */
export function looseName(g: GoldenIngredient, i: Pick<Ingredient, "name" | "nameEn" | "canonical">): boolean {
  return goldNames(g).some((gn) =>
    appNames(i).some((an) => {
      const x = tokens(gn), y = tokens(an);
      if (!x.length || !y.length) return false;
      const [short, long] = x.length <= y.length ? [x, y] : [y, x];
      if (short.every((w) => long.includes(w))) return true;
      const a = x.join(""), b = y.join("");
      return a.length >= 4 && b.length >= 4 && dice(a, b) >= 0.75;
    }),
  );
}
const dice = (a: string, b: string) => {
  const bg = (s: string) => Array.from({ length: s.length - 1 }, (_, k) => s.slice(k, k + 2));
  const x = bg(a), pool = bg(b);
  let hit = 0;
  for (const g of x) {
    const k = pool.indexOf(g);
    if (k >= 0) {
      hit++;
      pool.splice(k, 1);
    }
  }
  return (2 * hit) / (x.length + bg(b).length);
};

/** The app's section title for an ingredient ("Tadka", "Theeka pani"…), to respect components. */
const sectionTitle = (r: Recipe, i: Ingredient) => r.sections.find((s) => s.id === i.section)?.title ?? null;
export const componentFits = (component: string | undefined, title: string | null) => {
  if (!component || !title) return true; // no component on one side: can't disagree
  const c = tokens(component), t = tokens(title);
  return c.some((w) => t.includes(w));
};

export interface IngredientPairing {
  pairs: Array<{ gold: GoldenIngredient; app: Ingredient; componentOk: boolean }>;
  missed: GoldenIngredient[]; // golden items the app doesn't have (verify-only items excluded)
  invented: Ingredient[]; // app items with no golden match
}

/** Each golden item → at most one app item, preferring the one in the right component (tadka ghee vs cooker ghee). */
export function pairIngredients(golden: GoldenIngredient[], recipe: Recipe): IngredientPairing {
  const app = recipe.ingredients.filter((i) => !i.removed);
  const used = new Set<string>();
  const pairs: IngredientPairing["pairs"] = [];
  const missed: GoldenIngredient[] = [];
  // Component-specific golden items first, so a generic "salt" doesn't steal the khatta-meetha salt.
  const order = [...golden].sort((a, b) => Number(Boolean(b.component)) - Number(Boolean(a.component)));
  for (const g of order) {
    const candidates = app.filter((i) => !used.has(i.id) && ingredientMatches(g, i));
    const best = candidates.find((i) => componentFits(g.component, sectionTitle(recipe, i)) && sectionTitle(recipe, i) != null) ?? candidates[0];
    if (best) {
      used.add(best.id);
      pairs.push({ gold: g, app: best, componentOk: componentFits(g.component, sectionTitle(recipe, best)) });
    } else if (!g.verify) missed.push(g);
  }
  const verifyOnly = golden.filter((g) => g.verify);
  const invented = app.filter((i) => !used.has(i.id) && !verifyOnly.some((g) => ingredientMatches(g, i)) && !golden.some((g) => ingredientMatches(g, i)));
  return { pairs, missed, invented };
}

/** Share of a golden step's keywords found in an app step (synonyms and plurals applied). */
export function keywordShare(gs: GoldenStep, text: string): number {
  if (!gs.keywords.length) return 0;
  const words = tokens(text);
  const has = (k: string) => {
    const kt = tokens(k);
    return kt.length > 0 && kt.every((w) => words.some((x) => x === w || x.startsWith(w) || w.startsWith(x)));
  };
  return gs.keywords.filter(has).length / gs.keywords.length;
}

/** Longest increasing subsequence length (for "are the steps in the creator's order?"). */
export function lis(xs: number[]): number {
  const tails: number[] = [];
  for (const x of xs) {
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = x;
  }
  return tails.length;
}

export interface StepPairing {
  pairs: Array<{ gold: GoldenStep; app: Step; share: number }>;
  missed: GoldenStep[];
  order: number; // LIS / matched (1 = all in order)
}

/** Each golden step → the app step with most of its keywords (≥ 60%). */
export function pairSteps(golden: GoldenStep[], steps: Step[], threshold = 0.6): StepPairing {
  const pairs: StepPairing["pairs"] = [];
  const missed: GoldenStep[] = [];
  for (const g of golden) {
    let best: { app: Step; share: number } | null = null;
    for (const s of steps) {
      const share = Math.max(keywordShare(g, s.text), keywordShare(g, s.eli5Text ?? ""));
      if (share >= threshold && (!best || share > best.share)) best = { app: s, share };
    }
    if (best) pairs.push({ gold: g, ...best });
    else missed.push(g);
  }
  const idx = pairs.map((p) => steps.indexOf(p.app));
  return { pairs, missed, order: pairs.length ? lis(idx) / pairs.length : 0 };
}

/** Fuzzy title similarity (Dice on letter pairs), 0..1. */
export function titleSimilarity(a: string, b: string): number {
  const bigrams = (s: string) => {
    const t = s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const out: string[] = [];
    for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
    return out;
  };
  const x = bigrams(a), y = bigrams(b);
  if (!x.length || !y.length) return a.trim().toLowerCase() === b.trim().toLowerCase() ? 1 : 0;
  const pool = [...y];
  let hit = 0;
  for (const g of x) {
    const k = pool.indexOf(g);
    if (k >= 0) {
      hit++;
      pool.splice(k, 1);
    }
  }
  return (2 * hit) / (x.length + y.length);
}
