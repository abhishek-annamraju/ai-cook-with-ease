import { describe, expect, it } from "vitest";
import { applyEnrichment, buildRecipe, numbersPreserved } from "./build";
import { DAL_EXTRACT } from "./__fixtures__/dal";

const meta = { id: "yt_test", sourceUrl: "https://www.youtube.com/watch?v=abcdefghijk", platform: "youtube" as const, creator: { name: "Test Kitchen" }, inputKind: "video" as const, lengthSec: 600 };

describe("buildRecipe", () => {
  const r = buildRecipe(DAL_EXTRACT, meta);
  it("dedupes ingredients and computes numbers in code", () => {
    expect(r.ingredients.filter((i) => i.canonical === "pigeon pea")).toHaveLength(1);
    const dal = r.ingredients.find((i) => i.name === "toor dal")!;
    expect(dal.qty).toBe(1);
    expect(dal.unit).toBe("katori");
    expect(dal.nameHi).toBe("तूर दाल");
    const haldi = r.ingredients.find((i) => i.name === "haldi")!;
    expect(haldi.qty).toBe(0.5);
    expect(haldi.unit).toBe("chammach");
  });
  it("keeps estimates labelled and gaps declared", () => {
    const ghee = r.ingredients.find((i) => i.name === "ghee")!;
    expect(ghee.source).toBe("ai_estimated");
    expect(ghee.qtyRange).toEqual([1, 2]);
    expect(r.gaps.join(" ")).toMatch(/garlic/i);
    const hing = r.ingredients.find((i) => i.name === "hing")!;
    expect(hing.source).toBe("estimated_vague");
  });
  it("cross-checks steps vs ingredients", () => {
    expect(r.extraction.warnings.join(" ")).toMatch(/lal mirch/);
  });
  it("drops timestamps beyond the video length and normalises flame", () => {
    expect(r.steps[3].timestampSec).toBeNull();
    expect(r.steps[1].flame).toBe("medium");
    expect(r.steps[1].whistles).toBe(3);
  });
  it("computes diet from ingredients", () => {
    expect(r.dietTags).toContain("veg");
    expect(r.dietTags).not.toContain("vegan");
    expect(r.extraction.overallConfidence).toBeGreaterThan(0.5);
  });
  it("enrichment can't change numbers", () => {
    const e = applyEnrichment(r, {
      steps: [
        { idx: 1, eli5Text: "Cook the dal with haldi, salt and 3 cups water till 3 whistles.", doneness: "dal is soft and mashable", visualCueId: "pressure_whistle", prepAhead: null },
        { idx: 0, eli5Text: "Soak the dal for 45 minutes.", doneness: null, visualCueId: "rest", prepAhead: "Soak dal 30 min ahead" },
      ],
      tadka: [{ name: "jeera", cue: "when it splutters" }, { name: "hing", cue: "a second later" }],
      prepAhead: [], tags: ["Comfort Food", "dal"], dishType: "dal",
    });
    expect(e.steps[1].eli5Text).toMatch(/3 whistles/);
    expect(e.steps[0].eli5Text).toBeNull(); // 45 ≠ 30 → rejected
    expect(e.tadka?.[0].ingredientId).toBeTruthy();
    expect(e.prepAhead).toContain("Soak dal 30 min ahead");
    expect(e.tags).toContain("comfort food");
  });
});

describe("numbersPreserved", () => {
  it("works", () => {
    expect(numbersPreserved("Add 2 cups water", "Pour in 2 cups of water")).toBe(true);
    expect(numbersPreserved("Add 2 cups water", "Pour in 3 cups of water")).toBe(false);
    expect(numbersPreserved("Stir well", "Keep stirring for 2 minutes")).toBe(false);
  });
});

describe("glossary lookup", () => {
  it("trusts the creator's word over the model's English", () => {
    const x = { ...DAL_EXTRACT, ingredients: DAL_EXTRACT.ingredients.map((i) => (i.name === "ghee" ? { ...i, nameEn: "butter" } : i)) };
    const r = buildRecipe(x, { id: "g", sourceUrl: "u", platform: "text", creator: { name: "c" }, inputKind: "text" });
    const ghee = r.ingredients.find((i) => i.name === "ghee")!;
    expect(ghee.canonical).toBe("ghee");
    expect(ghee.nameHi).toBe("घी");
  });
});
