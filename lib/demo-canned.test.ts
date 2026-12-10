import { describe, expect, it } from "vitest";
import { applyModifier } from "@/lib/recipe/modify";
import { demoRecipeById } from "./demo";
import { demoDadiReply, demoModifierDiff } from "./demo-canned";

const dal = demoRecipeById("demo")!;
const poha = demoRecipeById("demo-poha")!;
const paneer = demoRecipeById("demo-paneer")!;

describe("demo modifiers (rule-based, demo only)", () => {
  it("less oil halves the fat through the real applyModifier", () => {
    const m = applyModifier(poha, "less_oil", demoModifierDiff(poha, "less_oil"));
    expect(m.possible).toBe(true);
    expect(m.recipe.ingredients.find((i) => i.name === "oil")?.qty).toBe(1);
    expect(poha.ingredients.find((i) => i.name === "oil")?.qty).toBe(2); // original untouched
  });
  it("no onion-garlic removes them and adds hing only when missing", () => {
    const d = demoModifierDiff(dal, "no_onion_garlic");
    const removed = d.ingredientChanges.filter((c) => c.action === "remove").map((c) => dal.ingredients.find((i) => i.id === c.ingredientId)?.name);
    expect(removed).toEqual(expect.arrayContaining(["lehsun", "pyaaz"]));
    expect(d.ingredientChanges.some((c) => c.action === "add")).toBe(false); // dal already has hing
  });
  it("vrat refuses honestly when the dish is a pulse", () => {
    const d = demoModifierDiff(dal, "vrat");
    expect(d.possible).toBe(false);
    expect(d.summary).toMatch(/toor dal/);
  });
  it("healthier swaps cream for curd", () => {
    const d = demoModifierDiff(paneer, "healthier");
    expect(d.ingredientChanges.find((c) => c.action === "replace")?.newName).toBe("curd");
  });
});

describe("demo Dadi", () => {
  it("answers swaps, amounts, doneness and flame from the recipe", () => {
    expect(demoDadiReply(dal, 2, "can I use oil instead of ghee?")).toMatch(/oil/i);
    expect(demoDadiReply(dal, 2, "kitna jeera?")).toMatch(/jeera: 1 tsp/);
    expect(demoDadiReply(dal, 2, "how do I know it's done?")).toMatch(/jeera splutters/i);
    expect(demoDadiReply(dal, 1, "which flame?")).toMatch(/medium/);
    expect(demoDadiReply(dal, 1, "tell me a joke")).toMatch(/demo/);
  });
});
