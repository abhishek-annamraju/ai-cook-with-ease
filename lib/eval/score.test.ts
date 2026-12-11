import { describe, expect, it } from "vitest";
import { GOLDEN, applyOverride } from "./golden";
import { ingredientMatches, pairIngredients, sameName, titleSimilarity } from "./match";
import { amountsAgree, compareAmounts, missCounts, scoreCase, type StepJudgement } from "./score";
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

/** A judge that says every golden step is covered by app step `map(i)`, and every cue is present. */
const perfectJudge = (c: ReturnType<typeof gold>, map: (i: number) => number[] = (i) => [Math.min(i, 7)]): StepJudgement => ({
  matches: c.steps.map((_, i) => ({ golden: i, app: map(i) })),
  cuesFound: (c.indianCues.doneness ?? []).map(() => true),
  costUsd: 0,
});

describe("scoring V3 (dal tadka)", () => {
  it("a faithful result has no app errors; only the unverified jeera rice is left to review", () => {
    const c = gold("v3-hebbars-dal-tadka");
    const s = scoreCase(c, { recipe: v3Good(), refused: false }, perfectJudge(c));
    expect(s.metrics.recall?.status).toBe("pass");
    expect(s.metrics.timers?.status).toBe("pass");
    expect(s.metrics.diet?.status).toBe("pass");
    expect(s.traps.filter((t) => t.result === "tripped")).toEqual([]);
    expect(Object.entries(s.metrics).filter(([, x]) => x.status === "fail").map(([k, x]) => `${k}: ${x.detail.join("; ")}`)).toEqual([]);
    expect(missCounts(s).app_wrong).toBe(0);
    expect(s.verdict).toBe("usable, needs review");
    expect(s.status).toBe("pending review");
    expect(s.misses!.filter((x) => x.reason !== "app_wrong").every((x) => x.reason === "gt_unverified" || x.reason === "extra_in_video")).toBe(true);
  });
  it("without a meaning judgement, steps are 'not judged' and the case can't be better than needs review", () => {
    const s = scoreCase(gold("v3-hebbars-dal-tadka"), { recipe: v3Good(), refused: false });
    expect(s.metrics.steps?.status).toBe("na");
    expect(s.metrics.steps?.secondary).toMatch(/keywords/);
    expect(s.verdict).toBe("usable, needs review");
    expect(s.verdictReason).toMatch(/not judged/);
  });
  it("steps by meaning: merged steps count, missing ones are app_wrong; keywords shown beside", () => {
    const c = gold("v3-hebbars-dal-tadka");
    const s = scoreCase(c, { recipe: v3Good(), refused: false }, perfectJudge(c, (i) => (i === 0 ? [] : [0])));
    expect(s.metrics.steps?.value).toBeCloseTo((c.steps.length - 1) / c.steps.length);
    expect(s.metrics.steps?.detail[0]).toMatch(/meaning .* keywords .* merged/);
    expect(s.misses!.filter((x) => x.metric === "steps" && x.reason === "app_wrong")).toHaveLength(1);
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

describe("fair scoring: partial credit, unverified ground truth, review reasons", () => {
  it("amounts: ±10% exact, ±25% close, ranges overlap, units converted, weight vs volume can't compare", () => {
    expect(compareAmounts({ lo: 1, hi: 1, unit: "cup" }, { lo: 1.2, hi: 1.2, unit: "cup" })).toBe("close");
    expect(compareAmounts({ lo: 1, hi: 1, unit: "cup" }, { lo: 1.5, hi: 1.5, unit: "cup" })).toBe("wrong");
    expect(compareAmounts({ lo: 2, hi: 3, unit: "tbsp" }, { lo: 3, hi: 4, unit: "tbsp" })).toBe("exact");
    expect(compareAmounts({ lo: 1, hi: 1, unit: "tsp" }, { lo: 1, hi: 1, unit: "chammach" })).toBe("exact"); // a spoon is 5–15 ml
    expect(compareAmounts({ lo: 1, hi: 1, unit: "cup" }, { lo: 240, hi: 240, unit: "ml" })).toBe("exact");
    expect(compareAmounts({ lo: 100, hi: 100, unit: "g" }, { lo: 1, hi: 1, unit: "cup" })).toBe("incomparable");
    expect(compareAmounts({ lo: 3, hi: 3, unit: "piece" }, { lo: 4, hi: 4, unit: "piece" })).toBe("wrong"); // counts exact
  });

  it("a close amount gets half credit and is listed as ≈", () => {
    const c = gold("v3-hebbars-dal-tadka");
    const r = v3Good();
    r.ingredients.find((i) => i.name === "toor dal")!.qty = 1.2; // golden 1 cup
    const s = scoreCase(c, { recipe: r, refused: false }, perfectJudge(c));
    expect(s.metrics.quantities?.detail.join(" ")).toMatch(/≈ toor dal.*half credit/);
    expect(s.metrics.quantities!.value!).toBeLessThan(1);
    expect(s.metrics.quantities!.value!).toBeGreaterThan(0.9);
  });

  it("V4's empty golden steps are n/a, pending ground truth — not 0%", () => {
    const c = gold("v4-kabitas-poha-nashta");
    const r = mkRecipe({ title: c.title, channel: c.channel, url: c.url, ings: [["poha", 1, "cup"]], steps: [["Wash the poha."]] });
    const s = scoreCase(c, { recipe: r, refused: false });
    expect(s.metrics.steps?.status).toBe("na");
    expect(s.metrics.steps?.pending).toBe(true);
    expect(s.metrics.steps?.value).toBeNull();
  });

  it("an app ingredient matching a 'verify' golden item is extra_in_video, not invented; a missing one is pending", () => {
    const c = gold("v1-manjula-poha");
    const withGM = mkRecipe({ title: c.title, channel: c.channel, url: c.url, ings: [["poha", 2, "cup"], ["garam masala", 0.25, "tsp"]], steps: [["Mix."]] });
    const s = scoreCase(c, { recipe: withGM, refused: false });
    expect(s.misses!.find((x) => /garam masala/.test(x.text))?.reason).toBe("extra_in_video");
    expect(s.metrics.invented?.detail.join(" ")).not.toMatch(/garam masala/);
    const without = scoreCase(c, { recipe: mkRecipe({ title: c.title, channel: c.channel, url: c.url, ings: [["poha", 2, "cup"]], steps: [["Mix."]] }), refused: false });
    expect(without.misses!.find((x) => /garam masala/.test(x.text))?.reason).toBe("gt_unverified");
  });

  it("an extra ingredient with a quote from the video is for review; with nothing behind it, it's app_wrong", () => {
    const c = gold("v3-hebbars-dal-tadka");
    const r = v3Good();
    r.ingredients.push({ id: "x1", name: "cashews", nameEn: "cashews", canonical: "cashew", qty: 5, unit: null, source: "creator_said", confidence: 0.6, evidence: { snippet: "add few cashews" } } as Ingredient);
    r.ingredients.push({ id: "x2", name: "paneer", nameEn: "paneer", canonical: "paneer", qty: 100, unit: "g", source: "ai_estimated", confidence: 0.4 } as Ingredient);
    const s = scoreCase(c, { recipe: r, refused: false }, perfectJudge(c));
    expect(s.misses!.find((x) => /cashews/.test(x.text))?.reason).toBe("extra_in_video");
    expect(s.misses!.find((x) => /paneer/.test(x.text))?.reason).toBe("app_wrong");
    expect(s.metrics.invented?.value).toBe(1);
  });

  it("golden items from the written recipe still count: 'blog' is not an excuse", () => {
    const c = gold("v1-manjula-poha");
    const r = mkRecipe({ title: c.title, channel: c.channel, url: c.url, ings: [["poha", 2, "cup"]], steps: [["Mix."]] });
    const s = scoreCase(c, { recipe: r, refused: false });
    expect(missCounts(s).app_wrong).toBeGreaterThan(10);
  });

  it("a recipe the app found is usable by default: misses make it 'usable, fix needed', only critical errors 'not usable'", () => {
    const c = gold("v3-hebbars-dal-tadka");
    const r = v3Good();
    r.ingredients = r.ingredients.filter((i) => !["moong dal", "bay leaf", "black cardamom", "kasuri methi", "tomato", "onion", "chilli powder"].includes(i.name));
    const s = scoreCase(c, { recipe: r, refused: false }, perfectJudge(c));
    expect(s.metrics.recall?.status).toBe("fail");
    expect(s.verdict).toBe("usable, fix needed");
    expect(s.verdictReason).toMatch(/^Usable, fix needed: .*ingredients? missed/);
  });

  it("tadka order is a similarity, not ✓/✗", () => {
    const c = gold("v3-hebbars-dal-tadka");
    const r = v3Good();
    // Swap the tadka: cumin before garlic.
    r.steps[5] = { ...r.steps[5], text: "For the tadka, heat 2 tbsp ghee, add cumin." };
    r.steps[6] = { ...r.steps[6], text: "Add garlic, kasuri methi, chilli powder and hing; pour over the dal." };
    const s = scoreCase(c, { recipe: r, refused: false }, perfectJudge(c));
    const line = s.metrics.cues!.detail.find((d) => /tadka order/.test(d))!;
    expect(line).toMatch(/tadka order \d+%/);
    expect(s.metrics.cues?.status).toBe("fail"); // the target is still "order exact"
    expect(s.metrics.cues!.value!).toBeGreaterThan(0);
  });

  it("critical rules are unchanged: unstated salt shown as 'creator said' is still not usable", () => {
    const v2 = gold("v2-nisha-veg-poha");
    const r = mkRecipe({ title: v2.title, channel: v2.channel, url: v2.url, ings: [["poha", 2, "cup"], ["salt", 1, "tsp", "creator_said"]], steps: [["Mix."]] });
    const s = scoreCase(v2, { recipe: r, refused: false }, perfectJudge(v2, () => [0]));
    expect(s.metrics.honesty?.critical).toBe(true);
    expect(s.verdict).toBe("not usable");
    expect(s.verdictReason).toMatch(/salt/);
  });
});
