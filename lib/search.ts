/** On-device recipe search: by name, custom name, ingredient (any language), tag — and "what I have". Pure. */
import { findGlossary } from "@/lib/glossary";
import type { Recipe } from "@/lib/types";

export interface Searchable {
  recipe: Recipe;
  customName: string | null;
  notes?: string;
}

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/(.)\1+/g, "$1") // "jeeraa" ~ "jeera", "pyaaz" ~ "pyaz"
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Edit distance ≤ 1 for words of 4+ letters ("panner" ~ "paneer"). */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function haystack(x: Searchable): string[] {
  const r = x.recipe;
  return [
    x.customName ?? "",
    r.title,
    r.titleHi ?? "",
    r.creator.name,
    r.cuisineRegion ?? "",
    ...r.tags,
    ...r.dietTags,
    ...r.ingredients.flatMap((i) => [i.name, i.nameEn, i.canonical, i.nameHi ?? ""]),
    x.notes ?? "",
  ]
    .map(norm)
    .filter(Boolean);
}

/** Every query word must match some word (prefix or a one-letter typo). Ranked: names first. */
export function searchRecipes<T extends Searchable>(items: T[], query: string): T[] {
  const words = norm(query).split(" ").filter(Boolean);
  if (!words.length) return items;
  const scored: Array<{ x: T; score: number }> = [];
  for (const x of items) {
    const fields = haystack(x);
    const tokens = fields.flatMap((f) => f.split(" "));
    let score = 0;
    let ok = true;
    for (const w of words) {
      const nameHit = [x.customName ?? "", x.recipe.title].map(norm).some((n) => n.split(" ").some((t) => t.startsWith(w)));
      if (nameHit) score += 3;
      else if (tokens.some((t) => t.startsWith(w) || near(t, w))) score += 1;
      else {
        ok = false;
        break;
      }
    }
    if (ok) scored.push({ x, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.x);
}

/** Canonical name for anything the cook types ("pyaz", "प्याज़", "onions" → "onion"). */
export function canonicalOf(word: string): string {
  return findGlossary(word)?.canonical ?? norm(word).replace(/(es|s)$/, "");
}

const PANTRY = new Set(["salt", "water", "oil", "turmeric", "red chilli powder", "sugar", "ghee", "cumin", "mustard seeds", "asafoetida"]);

export interface HaveMatch<T> {
  item: T;
  have: string[];
  missing: string[];
  coverage: number; // 0..1 of non-pantry, non-optional ingredients
}

/** "I have onion, tomato, paneer" → recipes ranked by how little you'd need to buy. Pantry staples are assumed. */
export function whatICanCook<T extends Searchable>(items: T[], haveList: string[]): HaveMatch<T>[] {
  const have = new Set(haveList.map(canonicalOf).filter(Boolean));
  if (!have.size) return [];
  return items
    .map((item) => {
      const need = item.recipe.ingredients.filter((i) => !i.optional && !i.removed && !PANTRY.has(i.canonical));
      const hit = need.filter((i) => have.has(i.canonical) || have.has(canonicalOf(i.nameEn)) || have.has(canonicalOf(i.name)));
      const missing = need.filter((i) => !hit.includes(i)).map((i) => i.name);
      return { item, have: hit.map((i) => i.name), missing, coverage: need.length ? hit.length / need.length : 0 };
    })
    .filter((m) => m.have.length > 0)
    .sort((a, b) => b.coverage - a.coverage || a.missing.length - b.missing.length);
}
