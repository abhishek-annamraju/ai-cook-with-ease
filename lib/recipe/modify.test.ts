import { describe, expect, it } from "vitest";
import { applyModifier } from "./modify";
import { buildRecipe } from "./build";
import { DAL_EXTRACT } from "./__fixtures__/dal";

const base = buildRecipe(DAL_EXTRACT, { id: "x", sourceUrl: "u", platform: "text", creator: { name: "c" }, inputKind: "text" });

describe("applyModifier", () => {
  it("never mutates the original and marks changes", () => {
    const ghee = base.ingredients.find((i) => i.name === "ghee")!;
    const out = applyModifier(base, "less_oil", {
      possible: true, summary: "Half the ghee", notes: [],
      ingredientChanges: [{ ingredientId: ghee.id, action: "reduce", newName: null, newQtyRaw: "1/2", newUnitRaw: "tbsp", reason: "half" }],
      stepChanges: [{ idx: 2, newText: "Heat 1/2 tbsp ghee, add jeera and hing." }],
    });
    expect(base.ingredients.find((i) => i.name === "ghee")!.qty).toBe(1.5); // original estimate midpoint untouched
    const g2 = out.recipe.ingredients.find((i) => i.id === ghee.id)!;
    expect(g2.qty).toBe(0.5);
    expect(g2.modifiedBy).toBe("less_oil");
    expect(out.recipe.steps[2].modifiedBy).toBe("less_oil");
    expect(base.steps[2].modifiedBy).toBeUndefined();
  });
  it("removes, replaces and flags vrat honestly", () => {
    const garlic = base.ingredients.find((i) => i.name === "garlic")!;
    const out = applyModifier(base, "vrat", {
      possible: true, summary: "vrat", notes: [],
      ingredientChanges: [{ ingredientId: garlic.id, action: "remove", newName: null, newQtyRaw: null, newUnitRaw: null, reason: "no garlic in vrat" }],
      stepChanges: [],
    });
    expect(out.recipe.ingredients.some((i) => i.id === garlic.id)).toBe(false);
    expect(out.notes[0]).toMatch(/vrat/); // toor dal is still a pulse → not vrat
  });
  it("respects 'not possible'", () => {
    const out = applyModifier(base, "vrat", { possible: false, summary: "Dal can't be vrat", notes: [], ingredientChanges: [], stepChanges: [] });
    expect(out.possible).toBe(false);
    expect(out.recipe).toBe(base);
  });
  it("adding an ingredient that's already there updates that row instead of adding a second one", () => {
    const jeera = base.ingredients.find((i) => i.name === "jeera")!;
    const before = base.ingredients.filter((i) => !i.removed).length;
    const out = applyModifier(base, "healthier", {
      possible: true, summary: "more jeera", notes: [],
      ingredientChanges: [
        { ingredientId: null, action: "add", newName: "cumin seeds", newQtyRaw: "1", newUnitRaw: "tsp", reason: "more flavour" },
        { ingredientId: null, action: "add", newName: "spinach", newQtyRaw: "1", newUnitRaw: "cup", reason: "greens" },
      ],
      stepChanges: [],
    });
    const rows = out.recipe.ingredients.filter((i) => !i.removed);
    expect(rows.filter((i) => i.canonical === jeera.canonical)).toHaveLength(1);
    expect(rows.find((i) => i.id === jeera.id)!.qty).toBe(2);
    expect(rows).toHaveLength(before + 1); // only spinach is new
  });
});
