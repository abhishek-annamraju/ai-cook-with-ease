/** Diet tags and allergens are computed in code from the glossary, so a tag can never contradict the ingredients. */
import { findGlossary } from "@/lib/glossary";
import vrat from "@/data/vrat.json";
import type { Ingredient } from "@/lib/types";

export interface DietInfo {
  dietTags: string[];
  allergens: string[];
  unknownIngredients: string[]; // not in the glossary — tags may be incomplete
}

const MEAT_WORDS = /\b(chicken|mutton|lamb|goat|beef|pork|bacon|ham|keema|fish|prawn|shrimp|crab|lobster|squid|machli|murg|gosht|jhinga|anchov|tuna|salmon|sardine)\b/i;
const EGG_WORDS = /\b(egg|eggs|anda|ande|mayonnaise|mayo)\b/i;
const DAIRY_WORDS = /\b(milk|cream|curd|yogurt|yoghurt|paneer|ghee|butter|cheese|khoya|mawa|malai|dahi|doodh|makhan)\b/i;

export function computeDiet(ingredients: Pick<Ingredient, "name" | "nameEn" | "canonical">[]): DietInfo {
  let meat = false, egg = false, dairy = false, onionGarlic = false, root = false, nonVrat = false;
  const allergens = new Set<string>();
  const unknown: string[] = [];
  for (const ing of ingredients) {
    const g = findGlossary(ing.canonical) ?? findGlossary(ing.nameEn) ?? findGlossary(ing.name);
    const text = `${ing.name} ${ing.nameEn} ${ing.canonical}`;
    if (g) {
      meat ||= g.meat;
      egg ||= g.egg;
      dairy ||= g.dairy;
      onionGarlic ||= g.onionGarlic;
      root ||= g.rootVeg;
      if (!g.vratOk || vrat.avoidNames.includes(g.canonical)) nonVrat = true;
      g.allergens.forEach((a) => allergens.add(a));
    } else {
      unknown.push(ing.nameEn || ing.name);
      nonVrat = true; // unknown → can't promise vrat
    }
    if (MEAT_WORDS.test(text)) meat = true;
    if (EGG_WORDS.test(text)) { egg = true; allergens.add("egg"); }
    if (DAIRY_WORDS.test(text)) { dairy = true; allergens.add("milk"); }
  }
  const tags: string[] = [];
  if (meat) tags.push("non-veg");
  else if (egg) tags.push("egg");
  else {
    tags.push("veg");
    if (!dairy && !unknown.length) tags.push("vegan");
    if (!onionGarlic && !unknown.length) tags.push("no-onion-garlic");
    if (!onionGarlic && !root && !unknown.length) tags.push("jain");
    if (!nonVrat) tags.push("vrat");
  }
  return { dietTags: tags, allergens: [...allergens].sort(), unknownIngredients: unknown };
}
