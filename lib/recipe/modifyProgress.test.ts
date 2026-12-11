import { describe, expect, it } from "vitest";
import { describeDiff } from "./modifyProgress";
import type { Ingredient } from "@/lib/types";

const ing = (id: string, nameEn: string, qtyRaw: string, unitRaw: string) => ({ id, nameEn, name: nameEn, qtyRaw, unitRaw }) as unknown as Ingredient;

describe("version progress lines", () => {
  it("says what changed, in plain words", () => {
    const recipe = { ingredients: [ing("i1", "ghee", "2", "tbsp"), ing("i2", "green chilli", "2", ""), ing("i3", "cream", "1/4", "cup")] };
    const lines = describeDiff(recipe, {
      ingredientChanges: [
        { ingredientId: "i1", action: "reduce", newName: null, newQtyRaw: "1", newUnitRaw: "tbsp", reason: "" },
        { ingredientId: "i2", action: "remove", newName: null, newQtyRaw: null, newUnitRaw: null, reason: "" },
        { ingredientId: "i3", action: "replace", newName: "curd", newQtyRaw: "1/4", newUnitRaw: "cup", reason: "" },
        { ingredientId: null, action: "add", newName: "lemon juice", newQtyRaw: "1", newUnitRaw: "tsp", reason: "" },
        { ingredientId: "i1", action: "keep", newName: null, newQtyRaw: null, newUnitRaw: null, reason: "" },
      ],
      stepChanges: [{ idx: 2, newText: "…" }],
    });
    expect(lines).toEqual(["Less ghee: 2 tbsp → 1 tbsp", "Leaving out green chilli", "cream → curd (1/4 cup)", "Adding lemon juice (1 tsp)", "Rewriting 1 step to match"]);
  });
  it("uses the worked-out amount, not the creator's words plus a unit", () => {
    const ghee = { id: "i1", nameEn: "ghee", name: "ghee", qtyRaw: "2 bade chammach", unitRaw: "tbsp", qty: 2, unit: "tbsp" } as unknown as Ingredient;
    const salt = { id: "i2", nameEn: "salt", name: "namak", qtyRaw: "thoda", unitRaw: null, qty: null, unit: null } as unknown as Ingredient;
    const lines = describeDiff({ ingredients: [ghee, salt] }, {
      ingredientChanges: [
        { ingredientId: "i1", action: "reduce", newName: null, newQtyRaw: "1", newUnitRaw: "tbsp", reason: "" },
        { ingredientId: "i2", action: "reduce", newName: null, newQtyRaw: "a pinch", newUnitRaw: null, reason: "" },
      ],
      stepChanges: [],
    });
    expect(lines).toEqual(["Less ghee: 2 tbsp → 1 tbsp", "Less salt: thoda → a pinch"]);
    const same = describeDiff({ ingredients: [ghee] }, { ingredientChanges: [{ ingredientId: "i1", action: "replace", newName: "Ghee", newQtyRaw: "1", newUnitRaw: "tsp", reason: "" }], stepChanges: [] });
    expect(same).toEqual(["ghee: 2 tbsp → 1 tsp"]);
  });
  it("caps a long list", () => {
    const recipe = { ingredients: [] };
    const many = Array.from({ length: 9 }, (_, n) => ({ ingredientId: null, action: "add" as const, newName: `x${n}`, newQtyRaw: null, newUnitRaw: null, reason: "" }));
    expect(describeDiff(recipe, { ingredientChanges: many, stepChanges: [] }).at(-1)).toBe("…and 3 more ingredient changes");
  });
});
