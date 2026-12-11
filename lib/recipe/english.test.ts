import { describe, expect, it } from "vitest";
import { englishWords, looksHinglish, needsTranslation, toEnglish } from "./english";
import { demoRecipeById } from "@/lib/demo";
import type { Recipe } from "@/lib/types";

describe("spotting Hinglish", () => {
  it("flags Hinglish and Hindi, not English that uses Indian food words", () => {
    expect(looksHinglish("Subah cooker mein rajma, 3 glass paani aur thoda namak daal kar 6 seeti lagao.")).toBe(true);
    expect(looksHinglish("धनिया डालें")).toBe(true);
    expect(looksHinglish("bareek kati hui")).toBe(true);
    expect(looksHinglish("Heat ghee and add jeera and hing for the tadka.")).toBe(false);
    expect(looksHinglish("Cook the dal until soft.")).toBe(false);
  });
});

describe("free word map", () => {
  it("turns common amounts and prep into English", () => {
    expect(englishWords("swaad anusaar")).toBe("to taste");
    expect(englishWords("2 bade chammach")).toBe("2 tbsp");
    expect(englishWords("1 chhota chammach")).toBe("1 tsp");
    expect(englishWords("thoda")).toBe("a little");
    expect(englishWords("bareek kati hui")).toBe("finely chopped");
    expect(englishWords("bhigo hua")).toBe("soaked");
  });
});

describe("the English view of a recipe", () => {
  const base = demoRecipeById("demo") as Recipe;
  const r: Recipe = {
    ...base,
    ingredients: base.ingredients.map((i, n) => (n === 0 ? { ...i, name: "pyaaz", nameEn: "onion", prep: "bareek kati hui", qtyRaw: "thoda" } : i)),
    steps: base.steps.map((s, n) => (n === 0 ? { ...s, text: "Subah cooker mein dal aur 3 glass paani daal kar 6 seeti lagao.", eli5Text: null } : s)),
  };

  it("uses English names but remembers the creator's word (for voice)", () => {
    const e = toEnglish(r);
    expect(e.ingredients[0].name).toBe("onion");
    expect(e.ingredients[0].nameSaid).toBe("pyaaz");
    expect(e.ingredients[0].prep).toBe("finely chopped");
    expect(e.ingredients[0].qtyRaw).toBe("a little");
  });

  it("asks the AI only for what the word map can't fix, and applies its answer", () => {
    const todo = needsTranslation(r).map((x) => x.key);
    expect(todo).toContain(`s${r.steps[0].idx}.text`);
    expect(todo).not.toContain(`i:${r.ingredients[0].id}.prep`);
    const e = toEnglish(r, { [`s${r.steps[0].idx}.text`]: "In the morning, pressure-cook the dal with 3 glasses of water for 6 whistles." });
    expect(e.steps[0].text).toMatch(/^In the morning/);
    expect(e.steps[0].eli5Text).toBe(e.steps[0].text); // no Hinglish "simple words" left behind
  });

  it("an English recipe needs no AI at all", () => {
    expect(needsTranslation(base)).toEqual([]);
  });
});

describe("kitchen nouns", () => {
  it("maps mixed-language steps for free", () => {
    expect(englishWords("In a cooker, add rajma, 3 glass paani, and a little namak.")).toBe("In a cooker, add kidney beans, 3 glass water, and a little salt.");
    expect(englishWords("Cook for 6 seeti.")).toBe("Cook for 6 whistles.");
    expect(englishWords("Heat ghee in a kadhai.")).toBe("Heat ghee in a wok.");
    expect(looksHinglish(englishWords("Cook for 6 seeti."))).toBe(false);
  });
});

describe("ingredient names", () => {
  it("prefers the mapped phrase for multi-word Hinglish names", () => {
    const base = demoRecipeById("demo") as Recipe;
    const r = { ...base, ingredients: [{ ...base.ingredients[0], name: "adrak lehsun ka paste", nameEn: "garlic" }, { ...base.ingredients[1], name: "jeera", nameEn: "cumin seeds" }] };
    const e = toEnglish(r);
    expect(e.ingredients[0].name).toBe("ginger-garlic paste");
    expect(e.ingredients[1].name).toBe("cumin seeds");
  });
});

describe("Hindi number words", () => {
  it("become digits before anything else, so they're protected", () => {
    expect(englishWords("Do chammach tel garam karo, phir teen hari mirch daalo.")).toBe("2 spoon tel garam karo, phir 3 green chillies daalo.");
    expect(englishWords("Ek katori rajma")).toBe("1 bowl kidney beans");
    expect(englishWords("Do it slowly")).toBe("Do it slowly");
  });
});
