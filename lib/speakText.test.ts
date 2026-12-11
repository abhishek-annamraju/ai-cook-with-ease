import { describe, expect, it } from "vitest";
import { speakable, speechChunks } from "./speakText";

describe("spoken text", () => {
  it("reads amounts in words", () => {
    expect(speakable("½ tsp turmeric")).toBe("half a teaspoon turmeric");
    expect(speakable("1–2 tbsp ghee")).toBe("1 to 2 tablespoons ghee");
    expect(speakable("1 tsp cumin seeds")).toBe("1 teaspoon cumin seeds");
    expect(speakable("2 tsp salt · ≈ a little")).toBe("2 teaspoons salt, a little");
    expect(speakable("1½ cups water")).toBe("1 and a half cups water");
  });
  it("splits long text into sentence-sized pieces", () => {
    const long = "Step 2. In a cooker, add kidney beans, 3 cups water and a little salt. You need: 1 cup kidney beans, 3 cups water, a little salt, 2 tablespoons ghee, 1 teaspoon cumin seeds, 2 onions, 1 teaspoon ginger-garlic paste, 3 tomatoes and some coriander leaves for the top.";
    const parts = speechChunks(long);
    expect(parts.length).toBeGreaterThan(2);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(160);
    expect(parts.join(" ").replace(/\s+/g, " ")).toBe(long.replace(/\s+/g, " "));
  });
});

describe("natural amounts", () => {
  it("reads fractions of a unit and vague amounts naturally", () => {
    expect(speakable("⅔ cups split pigeon peas")).toBe("two thirds of a cup split pigeon peas");
    expect(speakable("You need: 3 cups water, to taste salt.")).toBe("You need: 3 cups water, salt, to taste.");
  });
});

describe("pinches and handfuls", () => {
  it("reads tiny and by-eye amounts like a person", () => {
    expect(speakable("1/16 tsp hing")).toBe("a pinch of hing");
    expect(speakable("a small handful coriander leaves")).toBe("a small handful of coriander leaves");
  });
});

describe("decimals said as words", () => {
  it("English and Hinglish", () => {
    expect(speakable("1.5 tbsp refined oil")).toBe("1 and a half tablespoons refined oil");
    expect(speakable("ghee ki jagah 1.5 tbsp refined oil", "hinglish")).toBe("ghee ki jagah dedh tablespoon refined oil");
    expect(speakable("2.5 cups", "hinglish")).toBe("dhai cups");
    expect(speakable("3.5 cups", "hinglish")).toBe("saadhe 3 cups");
    expect(speakable("0.5 tsp", "hinglish")).toBe("aadha teaspoon");
    expect(speakable("1½ katori", "hinglish")).toBe("dedh katori");
    expect(speakable("0.75 cup")).toBe("three quarters of a cup");
  });
});
