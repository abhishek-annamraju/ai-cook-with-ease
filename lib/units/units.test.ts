import { describe, expect, it } from "vitest";
import { annotateTemperatures, displayQuantity, formatQty, normaliseQuantity, parseQuantity, resolveUnit, toGrams } from "./index";
import { findGlossary } from "@/lib/glossary";

describe("parseQuantity", () => {
  it.each([
    ["1", 1], ["1.5", 1.5], ["1 1/2", 1.5], ["1/2", 0.5], ["½", 0.5], ["1½", 1.5],
    ["aadha", 0.5], ["dedh", 1.5], ["dhai", 2.5], ["ek", 1], ["do", 2], ["teen", 3],
    ["sawa do", 2.25], ["paune teen", 2.75], ["१", 1], ["२", 2], ["डेढ़", 1.5],
  ])("%s → %s", (raw, v) => expect(parseQuantity(raw).value).toBeCloseTo(v));

  it("parses ranges", () => {
    expect(parseQuantity("1-2")).toEqual({ value: 1.5, range: [1, 2] });
    expect(parseQuantity("2 to 3").range).toEqual([2, 3]);
    expect(parseQuantity("do se teen").range).toEqual([2, 3]);
  });

  it("returns null for words it doesn't know (never guesses)", () => {
    expect(parseQuantity("some").value).toBeNull();
    expect(parseQuantity("").value).toBeNull();
    expect(parseQuantity(null).value).toBeNull();
  });
});

describe("resolveUnit", () => {
  it.each([
    ["bada chammach", "tbsp"], ["chhota chammach", "tsp"], ["tablespoons", "tbsp"], ["T", "tbsp"], ["t", "tsp"],
    ["katori", "katori"], ["Katoris", "katori"], ["grams", "g"], ["gm", "g"], ["glass", "glass"], ["seeti", "whistle"],
  ])("%s → %s", (raw, unit) => expect(resolveUnit(raw)).toBe(unit));
  it("unknown units are null", () => expect(resolveUnit("smidgen")).toBeNull());
});

describe("normaliseQuantity — honesty rules", () => {
  it("keeps creator values and computes numbers in code", () => {
    const n = normaliseQuantity({ qtyRaw: "dedh", unitRaw: "katori", name: "toor dal", aiSource: "creator_said" });
    expect(n.qty).toBe(1.5);
    expect(n.unit).toBe("katori");
    expect(n.source).toBe("creator_said");
    expect(n.note).toMatch(/varies/);
    expect(n.grams).toBeCloseTo(1.5 * 150 * 0.85);
  });

  it("maps 'chutki' to a typical value marked estimated_vague", () => {
    const n = normaliseQuantity({ qtyRaw: null, unitRaw: "chutki", name: "hing", aiSource: "creator_said" });
    expect(n.source).toBe("estimated_vague");
    expect(n.qty).toBeCloseTo(0.0625);
    expect(n.unit).toBe("tsp");
  });

  it("'andaaz se' never becomes a number", () => {
    const n = normaliseQuantity({ qtyRaw: "andaaz se", unitRaw: null, name: "namak", aiSource: "creator_said" });
    expect(n.qty).toBeNull();
    expect(n.source).toBe("estimated_vague");
  });

  it("no quantity and no estimate → declared gap", () => {
    const n = normaliseQuantity({ qtyRaw: null, unitRaw: null, name: "oil", aiSource: "unknown" });
    expect(n.qty).toBeNull();
    expect(n.gap).toMatch(/oil/);
  });

  it("AI estimates stay ranges and keep their label", () => {
    const n = normaliseQuantity({ qtyRaw: null, unitRaw: "tsp", name: "salt", aiSource: "ai_estimated", aiRange: [0.5, 1] });
    expect(n.source).toBe("ai_estimated");
    expect(n.qtyRange).toEqual([0.5, 1]);
  });

  it("doesn't convert to grams without a density", () => {
    expect(toGrams(1, "cup", "chopped spinach")).toBeNull();
    expect(toGrams(1, "cup", "atta")).toBeCloseTo(240 * 0.51);
    expect(toGrams(2, "kg", "anything")).toBe(2000);
  });

  it("unknown units are kept as said", () => {
    const n = normaliseQuantity({ qtyRaw: "2", unitRaw: "smidgens", name: "x", aiSource: "creator_said" });
    expect(n.unit).toBe("smidgens");
    expect(n.qty).toBe(2);
  });
});

describe("display", () => {
  it("formats fractions", () => {
    expect(formatQty(0.5)).toBe("½");
    expect(formatQty(1.25)).toBe("1¼");
    expect(formatQty(2)).toBe("2");
    expect(formatQty(0.98)).toBe("1");
    expect(formatQty(12.4)).toBe("12");
  });
  it("scales and converts systems", () => {
    const atta = { qty: 1, unit: "cup", qtyRange: null, canonical: "wheat flour", nameEn: "atta" };
    expect(displayQuantity(atta, 2, "indian")).toBe("2 cups");
    expect(displayQuantity(atta, 1, "metric")).toBe("120 g");
    const spinach = { qty: 1, unit: "katori", qtyRange: null, canonical: "spinach", nameEn: "spinach" };
    expect(displayQuantity(spinach, 1, "metric")).toBe("150 ml");
    expect(displayQuantity({ qty: 500, unit: "g", qtyRange: null, canonical: "paneer", nameEn: "paneer" }, 1, "us")).toMatch(/lb|oz/);
  });
  it("annotates temperatures", () => {
    expect(annotateTemperatures("Bake at 180°C for 20 min")).toBe("Bake at 180°C (356°F) for 20 min");
    expect(annotateTemperatures("Bake at 350F")).toBe("Bake at 350F (177°C)");
  });
});

describe("glossary", () => {
  it.each([
    ["jeera", "cumin"], ["Finely chopped pyaaz", "onion"], ["kasuri methi", "fenugreek leaf"], ["sendha namak", "rock salt"],
    ["hing", "asafoetida"], ["besan", "gram flour"], ["2 green chillies", "green chili"], ["Paneer cubes", "paneer"],
  ])("%s → %s", (name, canonical) => expect(findGlossary(name)?.canonical).toBe(canonical));
  it("returns null for unknowns", () => expect(findGlossary("dragonfruit")).toBeNull());
});

describe("regressions", () => {
  it("tiny amounts don't display as 0", () => expect(formatQty(0.0625)).toBe("1/16"));
  it("no quantity → no unit invented", () => {
    const n = normaliseQuantity({ qtyRaw: null, unitRaw: null, name: "dhaniya", aiSource: "creator_said" });
    expect(n.unit).toBeNull();
  });
});

describe("splitQtyUnit (model packed the unit into the quantity)", () => {
  it.each([
    ["2 bade chammach", null, 2, "tbsp"],
    ["1 chhota chammach", null, 1, "tsp"],
    ["ek katori", "katori", 1, "katori"],
    ["ek cup paani", "cup", 1, "cup"],
    ["3 tamatar ki", null, 3, "piece"],
    ["1", "medium", 1, "piece"],
  ] as const)("%s | %s", (q, u, qty, unit) => {
    const n = normaliseQuantity({ qtyRaw: q, unitRaw: u, name: "x", aiSource: "creator_said" });
    expect(n.qty).toBe(qty);
    expect(n.unit).toBe(unit);
  });
});
