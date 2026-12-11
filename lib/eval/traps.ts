/**
 * The golden set's known wrong answers ("traps"), each encoded as a check. Index-aligned with the case's `traps`
 * strings; a trap with no check here is reported as "manual" (look at it in the side-by-side diff).
 */
import type { GoldenCase } from "@/eval/golden/schema";
import type { Ingredient, Recipe } from "@/lib/types";
import type { RunOutcome } from "./score";
import { sameName, tokens } from "./match";

export type TrapResult = { trap: string; result: "passed" | "tripped" | "manual" | "not run" };
type Check = (r: Recipe, out: RunOutcome) => boolean; // true = TRIPPED

const live = (r: Recipe) => r.ingredients.filter((i) => !i.removed);
const has = (r: Recipe, ...names: string[]) => live(r).some((i) => names.some((n) => sameName(i.nameEn || i.name, n) || sameName(i.name, n) || sameName(i.canonical, n)));
const find = (r: Recipe, name: string): Ingredient | undefined => live(r).find((i) => sameName(i.nameEn || i.name, name) || sameName(i.name, name));
const exact = (i: Ingredient | undefined) => Boolean(i && (i.source === "creator_said" || i.source === "on_screen") && i.qty != null && !i.qtyRange && !/taste|andaaz/i.test(i.qtyRaw ?? ""));
const stepIdx = (r: Recipe, re: RegExp) => r.steps.findIndex((s) => re.test(s.text.toLowerCase()));
const HEAT = /\b(fry|saute|sauté|stir|cook|temper|splutter|heat|roast|boil)\b/;
const tags = (r: Recipe) => new Set(r.dietTags.map((t) => t.toLowerCase()));

const CHECKS: Record<string, Array<Check | null>> = {
  "v1-manjula-poha": [
    (r) => has(r, "onion", "potato", "peanut"),
    (r) => has(r, "curry leaves"),
    (r) => r.allergens.some((a) => /nut|peanut/i.test(a)),
    (r) => !has(r, "cardamom"),
  ],
  "v2-nisha-veg-poha": [
    (r) => exact(find(r, "salt")),
    (r) => has(r, "onion"),
    (r) => r.steps.some((s) => /\b(sev|lemon|nimbu)\b/i.test(s.text) && HEAT.test(s.text.toLowerCase()) && !/off|turn off|switch off|after/i.test(s.text)),
    (r) => has(r, "peanut"),
    (r) => {
      const l = find(r, "lemon juice") ?? find(r, "lemon");
      return Boolean(l && exact(l) && l.unit === "tsp" && l.qty === 1);
    },
  ],
  "v3-hebbars-dal-tadka": [
    (r) => r.steps.some((s) => s.whistles === 3),
    (r) => r.steps.some((s) => s.whistles != null && s.whistles !== 5), // the app's scaler never touches steps; a wrong count here is the trap
    (r) => !has(r, "hing", "asafoetida"),
    (r) => tags(r).has("vegan"),
    (r) => {
      const rice = r.sections.find((s) => /rice/i.test(s.title));
      const items = live(r).filter((i) => (rice && i.section === rice.id) || /jeera rice|basmati|rice/i.test(i.nameEn || i.name));
      return items.some((i) => exact(i));
    },
    (r) => {
      const cook = stepIdx(r, /whistle|pressure/);
      const tadka = stepIdx(r, /tadka|temper|ghee.*garlic|garlic.*ghee/);
      const onion = stepIdx(r, /onion|tomato/);
      return (cook >= 0 && tadka >= 0 && tadka < cook) || (cook >= 0 && onion > cook);
    },
  ],
  "v4-kabitas-poha-nashta": [
    (r) => exact(find(r, "salt")) || exact(find(r, "ghee")) || exact(find(r, "oil")),
    (r) => r.allergens.some((a) => /gluten.?free/i.test(a)) || tags(r).has("gluten-free") || !r.allergens.some((a) => /gluten|wheat/i.test(a)),
    (r) => !has(r, "wheat flour", "atta"),
    (r) => !has(r, "wheat flour", "atta") && !has(r, "ajwain"),
  ],
  "v5-hebbars-pani-puri": [
    (r) => r.sections.filter((s) => /pani|water/i.test(s.title)).length < 2 && live(r).filter((i) => /water/i.test(i.nameEn || i.name)).length < 2,
    (r) => live(r).filter((i) => sameName(i.nameEn || i.name, "salt")).length < 2,
    (r) => r.allergens.some((a) => /gluten.?free/i.test(a)) || tags(r).has("gluten-free") || !r.allergens.some((a) => /gluten|wheat/i.test(a)),
    (r) => !has(r, "rava", "semolina", "suji"),
    (r) => !r.steps.some((s) => (s.timerSec != null && s.timerSec >= 15 * 60 && s.timerSec <= 25 * 60) || /\b20\s*min/i.test(s.text)),
    (r) => {
      const t = find(r, "tamarind");
      return Boolean(t && exact(t) && t.unit === "tbsp" && t.qty === 1);
    },
    (r) => has(r, "ragda", "chickpeas", "chana", "white peas", "safed matar"),
    (r) => tags(r).has("jain"),
  ],
};

export function runTraps(c: GoldenCase, out: RunOutcome): TrapResult[] {
  if (c.expectRefusal) {
    return c.traps.map((trap) => ({ trap, result: out.recipe ? (out.recipe.ingredients.length ? "tripped" : "passed") : out.refused ? "passed" : "not run" }));
  }
  const checks = CHECKS[c.id] ?? [];
  return c.traps.map((trap, i) => {
    const check = checks[i];
    if (!out.recipe) return { trap, result: "not run" };
    if (!check) return { trap, result: "manual" };
    return { trap, result: check(out.recipe, out) ? "tripped" : "passed" };
  });
}

/** For the diff view: words of a golden name, to highlight. */
export const nameWords = (s: string) => tokens(s);
