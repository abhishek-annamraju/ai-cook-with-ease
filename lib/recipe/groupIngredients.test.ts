import { describe, expect, it } from "vitest";
import { groupByStep, groupByType } from "./groupIngredients";
import type { Ingredient } from "@/lib/types";

const ing = (id: string, name: string, nameEn: string, extra: Partial<Ingredient> = {}): Ingredient =>
  ({ id, name, nameEn, canonical: nameEn, source: "creator_said", confidence: 1, ...extra }) as Ingredient;

describe("grouping ingredients", () => {
  const list = [
    ing("1", "tel", "oil", { section: "s1" }),
    ing("2", "rai", "mustard seeds", { section: "s1", group: "tadka" }),
    ing("3", "haldi", "turmeric powder", { section: "s1" }),
    ing("4", "chawal", "cooked rice", { section: "s2" }),
    ing("5", "kokum", "kokum", { section: "s2" }),
  ];
  it("by type: fixed order, AI tag wins, unknowns go to Other, empty groups hidden", () => {
    const g = groupByType(list);
    expect(g.map((x) => x.key)).toEqual(["grain", "tadka", "masala", "oil", "other"]);
    expect(g.find((x) => x.key === "tadka")!.items.map((i) => i.id)).toEqual(["2"]);
  });
  it("by step keeps the creator's stages and order", () => {
    const g = groupByStep(list, [{ id: "s1", title: "Tempering", startSec: null }, { id: "s2", title: "Rice", startSec: null }]);
    expect(g.map((x) => x.title)).toEqual(["Tempering", "Rice"]);
  });
});
