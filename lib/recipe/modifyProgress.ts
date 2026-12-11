import { formatQty } from "@/lib/units";
import type { ModifierOutput } from "@/lib/ai/prompts/modifier";
import type { Recipe } from "@/lib/types";

/** Plain lines saying what a version changed ("Less ghee: 2 tbsp → 1 tbsp"), for the live progress panel. */
export function describeDiff(recipe: Pick<Recipe, "ingredients">, diff: Pick<ModifierOutput, "ingredientChanges" | "stepChanges">, max = 6): string[] {
  const byId = new Map(recipe.ingredients.map((i) => [i.id, i]));
  const amount = (q: string | null | undefined, u: string | null | undefined) => [q, u].filter(Boolean).join(" ");
  const lines: string[] = [];
  for (const c of diff.ingredientChanges ?? []) {
    const ing = c.ingredientId ? byId.get(c.ingredientId) : undefined;
    const name = ing?.nameEn ?? c.newName ?? "an ingredient";
    // The worked-out amount ("2 tbsp") reads cleaner than the creator's words ("2 bade chammach"); fall back to their words.
    const was = !ing ? "" : ing.qty != null ? amount(formatQty(ing.qty), ing.unit) : /[a-z]/i.test(ing.qtyRaw ?? "") ? (ing.qtyRaw ?? "") : amount(ing.qtyRaw, ing.unitRaw);
    const now = amount(c.newQtyRaw, c.newUnitRaw);
    if (c.action === "reduce") lines.push(`Less ${name}${was && now ? `: ${was} → ${now}` : now ? `: ${now}` : ""}`);
    else if (c.action === "remove") lines.push(`Leaving out ${name}`);
    else if (c.action === "replace" && (!c.newName || c.newName.toLowerCase() === name.toLowerCase())) lines.push(`${name}${was && now ? `: ${was} → ${now}` : now ? `: ${now}` : ""}`);
    else if (c.action === "replace") lines.push(`${name} → ${c.newName ?? "a swap"}${now ? ` (${now})` : ""}`);
    else if (c.action === "add") lines.push(`Adding ${c.newName ?? name}${now ? ` (${now})` : ""}`);
  }
  const shown = lines.slice(0, max);
  if (lines.length > max) shown.push(`…and ${lines.length - max} more ingredient change${lines.length - max > 1 ? "s" : ""}`);
  const steps = diff.stepChanges?.length ?? 0;
  if (steps) shown.push(`Rewriting ${steps} step${steps > 1 ? "s" : ""} to match`);
  if (!shown.length) shown.push("No ingredient changes needed — only small notes");
  return shown;
}
