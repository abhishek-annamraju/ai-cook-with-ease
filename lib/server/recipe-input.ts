import "server-only";
import { getRecipe } from "./store";
import type { Recipe } from "@/lib/types";

/** Gets a recipe by id from the global cache; falls back to the copy the client sent (device library). */
export async function resolveRecipe(body: Record<string, unknown>): Promise<Recipe | null> {
  const id = typeof body.recipeId === "string" ? body.recipeId : null;
  if (id) {
    const r = await getRecipe(id);
    if (r) return r;
  }
  const r = body.recipe as Recipe | undefined;
  if (r && typeof r === "object" && Array.isArray(r.ingredients) && Array.isArray(r.steps) && typeof r.title === "string" && r.creator?.name) {
    if (JSON.stringify(r).length > 300_000) return null;
    return r;
  }
  return null;
}

/** Compact, number-faithful recipe context for Dadi prompts. */
export function recipeContext(r: Recipe, stepIdx?: number | null): string {
  const ing = r.ingredients
    .map((i) => `- ${i.nameEn}${i.name !== i.nameEn ? ` (${i.name})` : ""}: ${i.qty != null ? `${i.qty} ${i.unit ?? ""}`.trim() : i.qtyRaw ?? "amount not stated"} [${i.source}]`)
    .join("\n");
  const steps = r.steps.map((s) => `${s.idx + 1}. ${s.text}`).join("\n");
  const cur = stepIdx != null && r.steps[stepIdx] ? `\nTHE COOK IS ON STEP ${stepIdx + 1}: ${r.steps[stepIdx].text}` : "";
  return `<recipe title="${r.title.replace(/"/g, "'")}" by="${r.creator.name.replace(/"/g, "'")}">\nIngredients:\n${ing}\nSteps:\n${steps}${cur}\n</recipe>`;
}
