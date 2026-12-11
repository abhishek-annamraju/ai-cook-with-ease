import { displayQuantity, type MeasureSystem } from "@/lib/units";
import { typicalAmount } from "@/lib/recipe/typical";
import type { Ingredient } from "@/lib/types";

/**
 * The amount as it should be SPOKEN. The screen shows ≈ and a colour for estimates; the voice has
 * neither, so it says the honesty out loud: "a pinch", "about 1 tsp", "not stated, about 1 tsp".
 * A creator's exact amount is spoken plainly.
 */
export function spokenAmount(ing: Ingredient, factor: number, system: MeasureSystem): string {
  const exact = displayQuantity(ing, factor, system) || null;
  switch (ing.source) {
    case "estimated_vague": {
      const words = ing.qtyRaw || ing.unitRaw;
      if (words) return factor !== 1 ? `${words}, scaled up — go by taste` : words;
      return exact ? about(exact) : typicalAmount(ing);
    }
    case "ai_estimated":
      return about(exact ?? typicalAmount(ing));
    case "unknown":
      return `not stated — ${about(exact ?? typicalAmount(ing))}`;
    default:
      return exact ?? ing.qtyRaw ?? typicalAmount(ing);
  }
}

/** "about 1 tsp", but "to taste" / "as needed" stay as they are. */
function about(amount: string): string {
  return /^(to taste|as needed|a pinch|a sprig|a small handful)$/i.test(amount) ? amount : `about ${amount}`;
}

/** "Salt: a pinch." — one ingredient answer for the voice. */
export function spokenHowMuch(ing: Ingredient, factor: number, system: MeasureSystem): string {
  return `${ing.name}: ${spokenAmount(ing, factor, system)}.`;
}
