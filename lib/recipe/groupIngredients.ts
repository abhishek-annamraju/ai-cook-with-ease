import type { Ingredient, Section } from "@/lib/types";
import { INGREDIENT_TYPES } from "@/lib/ingredientTypes";
import { iconFor } from "@/lib/ingredientIcon";

export type IngredientGroup = { key: string; title: string | null; items: Ingredient[] };

/** By cooking stage (Dal / Tadka / Masala…), keeping the creator's order. */
export function groupByStep(ings: Ingredient[], sections: Section[]): IngredientGroup[] {
  const byId = new Map(sections.map((s) => [s.id, s]));
  const groups: IngredientGroup[] = [];
  for (const ing of ings) {
    const key = ing.section ?? "_";
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, title: ing.section ? byId.get(ing.section)?.title ?? null : null, items: [] }));
    g.items.push(ing);
  }
  return groups;
}

/** By kind (grains, dals, vegetables, masalas…) in a fixed order; the AI's tag first, else the matched icon's type. Empty groups are left out. */
export function groupByType(ings: Ingredient[]): IngredientGroup[] {
  const buckets = new Map<string, Ingredient[]>();
  for (const ing of ings) {
    const t = iconFor(ing).type;
    buckets.set(t, [...(buckets.get(t) ?? []), ing]);
  }
  return INGREDIENT_TYPES.filter((t) => buckets.has(t.id)).map((t) => ({ key: t.id, title: t.label, items: buckets.get(t.id)! }));
}
