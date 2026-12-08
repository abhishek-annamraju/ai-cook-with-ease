import { describe, expect, it } from "vitest";
import { computeDiet } from "./diet";

const ing = (...names: string[]) => names.map((n) => ({ name: n, nameEn: n, canonical: n }));

describe("computeDiet — tags never contradict ingredients", () => {
  it("dal tadka with ghee is veg, not vegan", () => {
    const d = computeDiet(ing("toor dal", "ghee", "jeera", "hing", "onion", "tomato", "haldi", "salt"));
    expect(d.dietTags).toContain("veg");
    expect(d.dietTags).not.toContain("vegan");
    expect(d.dietTags).not.toContain("jain");
    expect(d.allergens).toEqual(expect.arrayContaining(["milk", "gluten"]));
  });
  it("chicken curry is non-veg", () => {
    expect(computeDiet(ing("chicken", "onion", "curd")).dietTags).toEqual(["non-veg"]);
  });
  it("sabudana khichdi with sendha namak is vrat", () => {
    const d = computeDiet(ing("sabudana", "peanuts", "potato", "sendha namak", "jeera", "green chilli", "ghee"));
    expect(d.dietTags).toContain("vrat");
    expect(d.dietTags).not.toContain("jain"); // potato is a root
    expect(d.allergens).toContain("peanuts");
  });
  it("regular salt breaks vrat", () => {
    expect(computeDiet(ing("sabudana", "salt")).dietTags).not.toContain("vrat");
  });
  it("unknown ingredients block strong claims", () => {
    const d = computeDiet(ing("toor dal", "mystery masala"));
    expect(d.dietTags).not.toContain("vegan");
    expect(d.unknownIngredients).toEqual(["mystery masala"]);
  });
  it("egg dishes", () => {
    expect(computeDiet(ing("eggs", "onion")).dietTags).toEqual(["egg"]);
  });
});
