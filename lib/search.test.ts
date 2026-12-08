import { describe, expect, it } from "vitest";
import { searchRecipes, whatICanCook, canonicalOf } from "./search";
import { DAL_EXTRACT } from "./recipe/__fixtures__/dal";
import { buildRecipe } from "./recipe/build";
import type { Recipe } from "./types";

const DAL = buildRecipe(DAL_EXTRACT, { id: "d1", sourceUrl: "u", platform: "text", creator: { name: "c" }, inputKind: "text" });
const paneer: Recipe = {
  ...DAL,
  id: "p1",
  title: "Shahi Paneer",
  tags: ["curry", "punjabi"],
  ingredients: [
    { ...DAL.ingredients[0], id: "a", name: "paneer", nameEn: "paneer", canonical: "paneer" },
    { ...DAL.ingredients[0], id: "b", name: "pyaaz", nameEn: "onion", canonical: "onion" },
    { ...DAL.ingredients[0], id: "c", name: "namak", nameEn: "salt", canonical: "salt" },
  ],
};
const items = [{ recipe: DAL, customName: "Mummy wali dal" }, { recipe: paneer, customName: null }];

describe("searchRecipes", () => {
  it("finds by custom name, title, ingredient and typo", () => {
    expect(searchRecipes(items, "mummy")[0].recipe.id).toBe(DAL.id);
    expect(searchRecipes(items, "shahi")[0].recipe.id).toBe("p1");
    expect(searchRecipes(items, "panner").map((x) => x.recipe.id)).toEqual(["p1"]);
    expect(searchRecipes(items, "onion").map((x) => x.recipe.id)).toContain("p1");
    expect(searchRecipes(items, "punjabi curry").map((x) => x.recipe.id)).toEqual(["p1"]);
    expect(searchRecipes(items, "biryani")).toEqual([]);
    expect(searchRecipes(items, "  ")).toHaveLength(2);
  });
});

describe("whatICanCook", () => {
  it("ranks by coverage and ignores pantry staples", () => {
    const r = whatICanCook(items, ["Paneer", "pyaz"]);
    expect(r[0].item.recipe.id).toBe("p1");
    expect(r[0].coverage).toBe(1);
    expect(r[0].missing).toEqual([]);
  });
  it("normalises names", () => {
    expect(canonicalOf("onions")).toBe("onion");
  });
});
