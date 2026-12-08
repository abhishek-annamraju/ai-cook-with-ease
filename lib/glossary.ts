/** Pinned ingredient names (Hindi/Hinglish ↔ English), diet flags and allergens. Data: data/ingredients_glossary.json */
import glossary from "@/data/ingredients_glossary.json";

export interface GlossaryEntry {
  names: string[];
  en: string;
  hi: string;
  canonical: string;
  icon: string;
  grain: boolean;
  onionGarlic: boolean;
  dairy: boolean;
  meat: boolean;
  egg: boolean;
  rootVeg: boolean;
  vratOk: boolean;
  allergens: string[];
  density?: string;
}

const ENTRIES = glossary.entries as GlossaryEntry[];
const INDEX = new Map<string, GlossaryEntry>();
for (const e of ENTRIES) {
  for (const n of [...e.names, e.en, e.canonical]) INDEX.set(norm(n), e);
}

function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const DROP_WORDS = /\b(fresh|chopped|finely|roughly|sliced|diced|grated|crushed|ground|whole|powdered|boiled|soaked|small|medium|large|big|ripe|raw|dry|dried|red|green|paste|kasoori|of|ka|ki|ke|for|and|or)\b/g;

/** Finds the glossary entry for an ingredient name ("Finely chopped pyaaz" → onion). */
export function findGlossary(name: string | null | undefined): GlossaryEntry | null {
  if (!name) return null;
  const n = norm(name);
  if (INDEX.has(n)) return INDEX.get(n)!;
  const stripped = n.replace(DROP_WORDS, " ").replace(/\s+/g, " ").trim();
  if (INDEX.has(stripped)) return INDEX.get(stripped)!;
  // singular
  const singular = stripped.replace(/(es|s)$/, "");
  if (INDEX.has(singular)) return INDEX.get(singular)!;
  // longest alias contained in the name (prefer "sendha namak" over "namak")
  let best: { e: GlossaryEntry; len: number } | null = null;
  for (const [alias, e] of INDEX) {
    if (alias.length < 3) continue;
    const re = new RegExp(`(^|\\s)${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$)`);
    if (re.test(n) && (!best || alias.length > best.len)) best = { e, len: alias.length };
  }
  return best?.e ?? null;
}

export const glossaryEntries = () => ENTRIES;
