import { describe, expect, it } from "vitest";
import { parsePage } from "./jsonld";
import { heuristicIngredients, looksLikeFullRecipe } from "./heuristic";

describe("JSON-LD", () => {
  it("reads a Recipe inside @graph with sections", () => {
    const html = `<html><head><meta property="og:site_name" content="Swasthi's Recipes"><script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebPage" },
        { "@type": ["Recipe"], name: "Chana Masala", author: { "@type": "Person", name: "Swasthi" }, recipeYield: ["4"], recipeIngredient: ["1 cup chickpeas", "2 tbsp oil"],
          recipeInstructions: [{ "@type": "HowToSection", name: "Soak", itemListElement: [{ "@type": "HowToStep", text: "Soak chickpeas overnight." }] }, { "@type": "HowToStep", text: "Cook &amp; serve." }] },
      ],
    })}</script></head></html>`;
    const p = parsePage(html);
    expect(p.hasJsonLd).toBe(true);
    expect(p.title).toBe("Chana Masala");
    expect(p.author).toBe("Swasthi");
    expect(p.siteName).toBe("Swasthi's Recipes");
    expect(p.text).toContain("- 1 cup chickpeas");
    expect(p.text).toContain("## Soak");
    expect(p.text).toContain("Cook & serve.");
  });
  it("falls back to page text", () => {
    const p = parsePage("<html><title>My Dal</title><body><script>evil()</script><p>Boil dal.</p></body></html>");
    expect(p.hasJsonLd).toBe(false);
    expect(p.title).toBe("My Dal");
    expect(p.text).toBe("Boil dal.");
  });
});

describe("heuristic fallback", () => {
  const desc = `Ingredients:\n- 1 cup toor dal\n- 2 tbsp ghee\n- 1/2 tsp haldi\n- 3 green chillies\n- dedh katori water\nMethod:\n1. Wash dal\n2. Cook\n3. Temper\n0:00 Intro\nhttps://instagram.com/x`;
  it("finds creator-written ingredient lines", () => {
    const lines = heuristicIngredients(desc);
    expect(lines.map((l) => l.name)).toEqual(["toor dal", "ghee", "haldi", "green chillies", "water"]);
    expect(lines[1]).toMatchObject({ qtyRaw: "2", unitRaw: "tbsp" });
  });
  it("detects a full recipe in the description", () => {
    expect(looksLikeFullRecipe(desc)).toBe(true);
    expect(looksLikeFullRecipe("Subscribe for more! Music by X")).toBe(false);
  });
});

describe("YouTube says 'login required'", () => {
  it("is only 'private' when YouTube says private; a bot check is 'blocked'", async () => {
    const { playabilityOf } = await import("@/lib/youtubePlayability");
    const p = (status: string, reason: string) => playabilityOf(status, reason);
    expect(p("LOGIN_REQUIRED", "Sign in to confirm you're not a bot")).toBe("blocked");
    expect(p("LOGIN_REQUIRED", "")).toBe("blocked");
    expect(p("LOGIN_REQUIRED", "This video is private")).toBe("private");
    expect(p("LOGIN_REQUIRED", "Sign in to confirm your age")).toBe("age_restricted");
    expect(p("ERROR", "Video unavailable")).toBe("removed");
    expect(p("OK", "")).toBe("ok");
  });
});

describe("isEmptyRecipe", () => {
  it("flags a 'recipe' with nothing written down, but not a refusal or a real recipe", async () => {
    const { isEmptyRecipe } = await import("./heuristic");
    const base = { isRecipe: true, ingredients: [], steps: [] } as unknown as Parameters<typeof isEmptyRecipe>[0];
    expect(isEmptyRecipe(base)).toBe(true);
    expect(isEmptyRecipe({ ...base!, isRecipe: false })).toBe(false);
    expect(isEmptyRecipe({ ...base!, steps: [{ text: "Boil" }] } as never)).toBe(false);
    expect(isEmptyRecipe(null)).toBe(false);
  });
});
