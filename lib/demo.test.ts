import { describe, expect, it } from "vitest";
import { demoRecipe } from "./demo";

describe("demo recipe", () => {
  const r = demoRecipe();
  it("is built by real code: numbers parsed, sources kept, tadka linked", () => {
    expect(r.ingredients.find((i) => i.name === "toor dal")).toMatchObject({ qty: 1, unit: "katori", source: "creator_said" });
    expect(r.ingredients.find((i) => i.name === "lehsun")).toMatchObject({ qty: 6, unit: "clove" });
    expect(r.ingredients.find((i) => i.name === "ghee")?.source).toBe("ai_estimated");
    expect(r.ingredients.find((i) => i.name === "hara dhaniya")?.source).toBe("unknown");
    expect(r.tadka?.every((t) => t.ingredientId)).toBe(true);
    expect(r.steps.every((s) => s.eli5Text)).toBe(true); // numbers preserved, so none rejected
    expect(r.dietTags).toContain("veg");
    expect(r.extraction.costUsd).toBe(0);
  });
});
