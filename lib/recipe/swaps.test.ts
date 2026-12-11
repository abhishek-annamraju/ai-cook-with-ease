import { describe, expect, it } from "vitest";
import { applySwaps } from "./swaps";
import { demoRecipeById } from "@/lib/demo";
import type { Recipe } from "@/lib/types";

const base = demoRecipeById("demo") as Recipe;
const hing = base.ingredients.find((i) => /hing/i.test(i.name))!;
const chilli = base.ingredients.find((i) => /mirch|chilli/i.test(i.name))!;

describe("swaps", () => {
  it("replaces the ingredient everywhere the cook looks, and keeps where it came from", () => {
    const r = applySwaps(base, { [chilli.id]: { from: chilli.name, to: "green chillies", qtyRaw: "2", note: "milder, add with the garlic" } });
    const i = r.ingredients.find((x) => x.id === chilli.id)!;
    expect(i.name).toBe("green chillies");
    expect(i.swap?.from).toBe(chilli.name);
    expect(i.source).toBe("ai_estimated");
    const stepWithIt = r.steps.find((s) => s.ingredientIds.includes(chilli.id))!;
    expect(stepWithIt.text).toMatch(/green chillies/);
    expect(stepWithIt.text).toMatch(/Use green chillies instead of/);
  });
  it("a skipped ingredient stays listed, marked skipped", () => {
    const r = applySwaps(base, { [hing.id]: { from: hing.name, skipped: true, note: "the dal is fine without it" } });
    expect(r.ingredients.find((x) => x.id === hing.id)?.swap?.skipped).toBe(true);
  });
  it("no swaps, no change", () => {
    expect(applySwaps(base, {})).toBe(base);
  });
});
