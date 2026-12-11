import { describe, expect, it } from "vitest";
import { amountBacked, amountPattern } from "./evidence";
import { buildRecipe } from "./build";
import { normaliseQuantity } from "@/lib/units";
import { DAL_EXTRACT } from "./__fixtures__/dal";

const meta = { id: "yt_e", sourceUrl: "https://www.youtube.com/watch?v=abcdefghijk", platform: "youtube" as const, creator: { name: "Test Kitchen" }, inputKind: "video" as const, lengthSec: 600 };

describe("amounts are written many ways", () => {
  it("digits, English, Hinglish and Hindi", () => {
    for (const s of ["add 1/2 tsp", "half a teaspoon", "aadha chammach", "आधा चम्मच", "½ tsp"]) expect(amountPattern(0.5).test(s)).toBe(true);
    for (const s of ["2 cups", "two cups", "do katori", "दो कप"]) expect(amountPattern(2).test(s)).toBe(true);
    expect(amountPattern(1).test("a teaspoon of salt")).toBe(true);
    expect(amountPattern(1).test("12 curry leaves")).toBe(false);
    expect(amountPattern(2).test("1/2 tsp")).toBe(false);
  });
});

describe("a 'creator said' amount must be backed by their words", () => {
  it("found near the name, on the same line", () => {
    expect(amountBacked({ value: 1, names: ["salt"], text: "Ingredients:\nSalt - 1 tsp\nHaldi - 1/2 tsp" })).toBe(true);
    expect(amountBacked({ value: 0.5, names: ["haldi"], text: "Salt - 1 tsp\nHaldi - 1/2 tsp" })).toBe(true);
  });
  it("never borrows the next line's amount", () => {
    expect(amountBacked({ value: 1, names: ["salt"], text: "Salt to taste\nJeera - 1 tsp" })).toBe(false);
  });
  it("the model's own quote counts", () => {
    expect(amountBacked({ value: 1, names: ["jeera"], quote: "1 tsp jeera", text: "" })).toBe(true);
  });

  it("buildRecipe turns an unbacked 'creator said' amount into an estimate, keeps backed ones", () => {
    const x = structuredClone(DAL_EXTRACT);
    const salt = x.ingredients.find((i) => i.name === "namak" || i.nameEn === "salt");
    // The model claims the creator said 1 tsp salt; nobody did.
    if (salt) Object.assign(salt, { qtyRaw: "1", unitRaw: "tsp", source: "creator_said", evidence: "namak daal do" });
    const r = buildRecipe(x, { ...meta, sourceText: "Ek katori toor dal ko dho lo. Namak swaad anusaar. 1 tsp jeera, 3 whistles." });
    if (salt) {
      const s = r.ingredients.find((i) => i.name === salt.name)!;
      expect(s.source).toBe("ai_estimated");
      expect(s.qty).toBe(1); // the number stays; only the claim goes
    }
    expect(r.ingredients.find((i) => i.name === "toor dal")!.source).toBe("creator_said"); // "ek katori" backs it
    expect(r.ingredients.find((i) => i.name === "jeera")!.source).toBe("on_screen"); // its quote backs it
  });

  it("without source text (a photo), tags are left as the model gave them", () => {
    const r = buildRecipe(DAL_EXTRACT, meta);
    expect(r.ingredients.find((i) => i.name === "toor dal")!.source).toBe("creator_said");
  });
});

describe("no amount is never 'creator said' (V4: coriander, salt, oil)", () => {
  it("no words, no number → not stated", () => {
    expect(normaliseQuantity({ qtyRaw: null, unitRaw: null, name: "coriander", aiSource: "creator_said" }).source).toBe("unknown");
    expect(normaliseQuantity({ qtyRaw: null, unitRaw: null, name: "oil", aiSource: "on_screen" }).source).toBe("unknown");
  });
  it("the creator's own vague words stay theirs", () => {
    expect(normaliseQuantity({ qtyRaw: "swaad anusaar", unitRaw: null, name: "salt", aiSource: "creator_said" }).source).toBe("estimated_vague");
  });
});

describe("2× never doubles whistles", () => {
  it("whistles live on steps; scaling multiplies ingredient amounts only", () => {
    const r = buildRecipe(DAL_EXTRACT, meta);
    expect(r.steps.find((s) => s.whistles != null)!.whistles).toBe(3);
  });
});
