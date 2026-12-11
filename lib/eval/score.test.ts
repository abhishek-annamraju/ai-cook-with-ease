import { describe, expect, it } from "vitest";
import { GOLDEN, applyOverride } from "./golden";
import { ingredientMatches, pairIngredients, sameName, titleSimilarity } from "./match";
import { amountsAgree, scoreCase } from "./score";
import type { Ingredient, QtySource, Recipe, Step } from "@/lib/types";

const gold = (id: string) => GOLDEN.find((c) => c.id === id)!;

type I = [name: string, qty: number | null, unit: string | null, source?: QtySource, section?: string, extra?: Partial<Ingredient>];
type S = [text: string, extra?: Partial<Step>];
function mkRecipe(o: { title: string; channel: string; url: string; ings: I[]; steps: S[]; tags?: string[]; allergens?: string[]; sections?: string[] }): Recipe {
  const sections = (o.sections ?? []).map((t, i) => ({ id: `s${i + 1}`, title: t, startSec: null }));
  return {
    id: "t", sourceUrl: o.url, platform: "youtube", creator: { name: o.channel }, title: o.title, tags: [], dietTags: o.tags ?? ["veg"], allergens: o.allergens ?? [],
    equipment: [], sections, prepAhead: [], gaps: [], createdAt: "",
    ingredients: o.ings.map(([name, qty, unit, source = "creator_said", section, extra], k) => ({
      id: `i${k}`, name, nameEn: name, canonical: name, qty, unit, source, confidence: 0.9, section: section ? sections.find((s) => s.title === section)?.id ?? null : null, ...extra,
    })),
    steps: o.steps.map(([text, extra], k) => ({ idx: k, text, ingredientIds: [], confidence: 0.9, ...extra })),
    extraction: { model: "test", costUsd: 0, overallConfidence: 0.9 } as Recipe["extraction"],
  } as Recipe;
}

const v3Good = (over: Partial<{ whistles: number; tags: string[]; allergens: string[]; hing: boolean }> = {}) =>
  mkRecipe({
    title: "Dal Tadka & Jeera Rice Recipe in Cooker - New Way Dhaba Style", channel: "Hebbars Kitchen", url: "https://www.youtube.com/watch?v=bQ6Ap-EzXSc",
    sections: ["Dal", "Tadka"],
    ings: [
      ["toor dal", 1, "cup", "on_screen", "Dal"], ["moong dal", 0.5, "cup", "on_screen", "Dal"], ["tomato", 2, null, "on_screen", "Dal"], ["onion", 1, null, "on_screen", "Dal"],
      ["garlic", 10, "clove", "on_screen", "Dal"], ["bay leaf", 1, null, "on_screen", "Dal"], ["black cardamom", 1, null, "on_screen", "Dal"], ["turmeric", 0.5, "tsp", "on_screen", "Dal"],
      ["salt", 1, "tsp", "on_screen", "Dal"], ["ghee", 2, "tsp", "on_screen", "Dal"], ["water", 4, "cup", "on_screen", "Dal"],
      ["ghee", 2, "tbsp", "on_screen", "Tadka"], ["garlic", 4, "clove", "on_screen", "Tadka"], ["jeera", 1, "tsp", "on_screen", "Tadka"], ["kasuri methi", 2, "tsp", "on_screen", "Tadka"],
      ["chilli powder", 1, "tsp", "on_screen", "Tadka"], ...(over.hing === false ? [] : [["hing", 0.125, "tsp", "estimated_vague", "Tadka", { qtyRaw: "pinch" }] as I]), ["coriander leaves", 2, "tbsp", "on_screen"],
    ],
    steps: [
      ["Rinse toor dal and moong dal and add to the cooker."],
      ["Add tomato, onion, garlic, bay leaf, black cardamom, turmeric and salt."],
      ["Add 2 tsp ghee and 4 cups water."],
      [`Pressure cook for ${over.whistles ?? 5} whistles.`, { whistles: over.whistles ?? 5 }],
      ["Mash the dal and adjust consistency."],
      ["For the tadka, heat 2 tbsp ghee and fry garlic for 1 minute.", { timerSec: 60 }],
      ["Add cumin, kasuri methi, chilli powder and hing; let it splutter and pour over the dal."],
      ["Add coriander and serve with jeera rice."],
    ],
    tags: over.tags ?? ["veg"],
    allergens: over.allergens ?? ["dairy"],
  });

describe("matching", () => {
  it("knows the kitchen synonyms", () => {
    const g = (name: string, hindi?: string) => ({ name, hindi, qty: null, unit: null, source: "blog" as const });
    for (const [golden, app] of [["cumin", "jeera"], ["mustard seeds", "rai"], ["curry leaves", "kadi patta"], ["rava", "suji"], ["turmeric", "haldi"], ["coriander leaves", "hara dhaniya"], ["cilantro", "coriander leaves"]])
      expect(ingredientMatches(g(golden), { name: app, nameEn: app, canonical: app }), `${golden} ~ ${app}`).toBe(true);
  });
  it("keeps different things apart (same head noun required)", () => {
    expect(sameName("green chilli", "red chilli powder")).toBe(false);
    expect(sameName("coriander", "coriander powder")).toBe(false);
    expect(sameName("chilli powder", "red chilli powder")).toBe(true);
    expect(sameName("thick poha", "poha")).toBe(true);
  });
  it("puts the tadka ghee with the tadka, not the cooker", () => {
    const p = pairIngredients(gold("v3-hebbars-dal-tadka").ingredients, v3Good());
    const tadkaGhee = p.pairs.find((x) => x.gold.name === "ghee" && x.gold.component === "tadka")!;
    expect(tadkaGhee.app.qty).toBe(2);
    expect(tadkaGhee.app.unit).toBe("tbsp");
    expect(tadkaGhee.componentOk).toBe(true);
  });
  it("compares amounts within ±10%, ranges by overlap, counts exactly", () => {
    expect(amountsAgree({ lo: 1, hi: 1, unit: "cup" }, { lo: 1.05, hi: 1.05, unit: "cup" })).toBe(true);
    expect(amountsAgree({ lo: 1, hi: 1, unit: "cup" }, { lo: 1.3, hi: 1.3, unit: "cup" })).toBe(false);
    expect(amountsAgree({ lo: 3, hi: 4, unit: "tbsp" }, { lo: 4, hi: 5, unit: "tbsp" })).toBe(true);
    expect(amountsAgree({ lo: 10, hi: 10, unit: "clove" }, { lo: 9, hi: 9, unit: "clove" })).toBe(false);
    expect(titleSimilarity("Poha (Flattened Rice)", "Poha - Flattened Rice")).toBeGreaterThan(0.8);
  });
});

describe("scoring V3 (dal tadka)", () => {
  it("a faithful result is usable", () => {
    const s = scoreCase(gold("v3-hebbars-dal-tadka"), { recipe: v3Good(), refused: false });
    expect(s.metrics.recall?.status).toBe("pass");
    expect(s.metrics.timers?.status).toBe("pass");
    expect(s.metrics.diet?.status).toBe("pass");
    expect(s.traps.filter((t) => t.result === "tripped")).toEqual([]);
    expect(Object.entries(s.metrics).filter(([, x]) => x.status === "fail").map(([k, x]) => `${k}: ${x.detail.join("; ")}`)).toEqual([]);
    expect(s.verdict).toBe("usable");
  });
  it("3 whistles trips the trap and fails timers", () => {
    const s = scoreCase(gold("v3-hebbars-dal-tadka"), { recipe: v3Good({ whistles: 3 }), refused: false });
    expect(s.traps.find((t) => t.trap === "3 whistles")?.result).toBe("tripped");
    expect(s.metrics.timers?.status).toBe("fail");
    expect(s.verdict).not.toBe("usable");
  });
  it("tagging ghee dal vegan, or missing the dairy allergen, is caught (missed allergen = critical)", () => {
    expect(scoreCase(gold("v3-hebbars-dal-tadka"), { recipe: v3Good({ tags: ["veg", "vegan"] }), refused: false }).traps.find((t) => t.trap === "tagged vegan")?.result).toBe("tripped");
    const s = scoreCase(gold("v3-hebbars-dal-tadka"), { recipe: v3Good({ allergens: [] }), refused: false });
    expect(s.metrics.diet?.critical).toBe(true);
    expect(s.verdict).toBe("not usable");
  });
  it("missing hing trips its trap", () => {
    expect(scoreCase(gold("v3-hebbars-dal-tadka"), { recipe: v3Good({ hing: false }), refused: false }).traps.find((t) => t.trap === "hing missed")?.result).toBe("tripped");
  });
});

describe("honesty", () => {
  const v2 = (salt: I) =>
    mkRecipe({
      title: "Vegetable Poha Recipe", channel: "Nisha Madhulika", url: "https://www.youtube.com/watch?v=ae4ChY88L_U",
      ings: [["poha", 2, "cup"], ["potato", 1, null], ["green peas", 0.25, "cup"], ["carrot", 0.25, "cup"], ["baby corn", 0.25, "cup"], ["coriander leaves", 2, "tbsp", "creator_said", undefined, { qtyRange: [2, 3] }],
        ["sev", 0.5, "cup"], ["oil", 3.5, "tbsp", "creator_said", undefined, { qtyRange: [3, 4] }], ["curry leaves", 6.5, null, "creator_said", undefined, { qtyRange: [6, 7] }], ["lemon", 1, null],
        ["green chilli", 1, null], ["turmeric", 0.25, "tsp"], ["mustard seeds", 0.5, "tsp"], salt, ["sugar", 1, "tsp"]],
      steps: [["Wash and drain the poha."]], allergens: ["mustard"],
    });
  it("an unstated salt shown as exact 'creator said' is a critical fail", () => {
    const s = scoreCase(gold("v2-nisha-veg-poha"), { recipe: v2(["salt", 1, "tsp", "creator_said"]), refused: false });
    expect(s.metrics.honesty?.critical).toBe(true);
    expect(s.traps[0].result).toBe("tripped");
    expect(s.verdict).toBe("not usable");
  });
  it("salt marked 'to taste' is honest", () => {
    const s = scoreCase(gold("v2-nisha-veg-poha"), { recipe: v2(["salt", null, null, "estimated_vague", undefined, { qtyRaw: "as per taste" }]), refused: false });
    expect(s.metrics.honesty?.critical).toBeFalsy();
    expect(s.traps[0].result).toBe("passed");
  });
});

describe("refusal and provider errors", () => {
  const r1 = applyOverride(gold("r1-refusal"), { url: "https://www.youtube.com/shorts/abcdefghijk" });
  it("needs its URL before it can be scored", () => {
    expect(scoreCase(gold("r1-refusal"), { recipe: null, refused: true }).status).toBe("needs ground truth");
  });
  it("passes only when the app refuses with no ingredients", () => {
    expect(scoreCase(r1, { recipe: null, refused: true }).status).toBe("pass");
    const made = mkRecipe({ title: "x", channel: "Mark Wiens", url: r1.url, ings: [["rice", 1, "cup"]], steps: [["eat"]] });
    const s = scoreCase(r1, { recipe: made, refused: false });
    expect(s.status).toBe("fail");
    expect(s.traps[0].result).toBe("tripped");
  });
  it("a Gemini billing error is a result, shown as provider_error", () => {
    const s = scoreCase(gold("v1-manjula-poha"), { recipe: null, refused: false, providerError: { code: "402", message: "prepayment credits are depleted" } });
    expect(s.status).toBe("provider_error");
  });
});
