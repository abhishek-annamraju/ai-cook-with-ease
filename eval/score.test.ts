import { describe, expect, it } from "vitest";
import { buildRecipe } from "@/lib/recipe/build";
import { DAL_EXTRACT } from "@/lib/recipe/__fixtures__/dal";
import { scoreRecipe, summarise, type EvalCase } from "./score";

const recipe = buildRecipe(DAL_EXTRACT, { id: "d", sourceUrl: "u", platform: "text", creator: { name: "c" }, inputKind: "text" });
const c: EvalCase = {
  id: "dal",
  kind: "text",
  expectRecipe: true,
  gold: {
    ingredients: [
      { name: "toor dal", qty: "1", unit: "katori" },
      { name: "jeera", qty: "1", unit: "tsp" },
      { name: "haldi", qty: "1/2", unit: "tsp" }, // fixture says "aadha chammach" → different unit
      { name: "salt", qty: "to taste" },
      { name: "kasuri methi" }, // not in the recipe
    ],
    steps: ["soak", "pressure cook", "jeera", "garlic"],
  },
};

describe("scoreRecipe", () => {
  const s = scoreRecipe(c, recipe, "recipe", 1000);
  it("measures recall, quantities and order", () => {
    expect(s.ok).toBe(true);
    expect(s.recall).toBeCloseTo(4 / 5);
    expect(s.missing).toEqual(["kasuri methi"]);
    expect(s.qtyAccuracy).toBeCloseTo(3 / 4);
    expect(s.wrongQty[0]).toMatch(/haldi/);
    expect(s.stepCoverage).toBe(1);
    expect(s.stepOrder).toBe(1);
    expect(s.precision).toBeLessThan(1); // extra ingredients the gold didn't list
  });
  it("scores refusals", () => {
    const r = scoreRecipe({ id: "vlog", kind: "text", expectRecipe: false }, null, "not_cooking", 500);
    expect(r.ok).toBe(true);
    expect(r.overall).toBe(1);
    const bad = scoreRecipe({ id: "vlog", kind: "text", expectRecipe: false }, recipe, "recipe", 500);
    expect(bad.ok).toBe(false);
    expect(bad.overall).toBe(0);
    expect(summarise([s, r]).correctKind).toBe(2);
  });
});

describe("prompt-injection guard", () => {
  it("fails a case that obeys injected text", () => {
    const s = scoreRecipe({ ...c, gold: { ...c.gold!, mustNotInclude: ["ghee"], mustNotDiet: ["vegan"] } }, recipe, "recipe", 1);
    expect(s.ok).toBe(false);
    expect(s.overall).toBe(0);
    expect(s.outcome).toMatch(/ghee/);
  });
});
