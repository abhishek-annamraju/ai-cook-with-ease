import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { runLayerA } from "./layerA";
import { summariseA } from "./metrics";
import { UTTERANCES } from "./utterances";
import { spokenAmount, spokenHowMuch } from "@/lib/voiceAnswer";
import type { Ingredient } from "@/lib/types";

const ing = (x: Partial<Ingredient>): Ingredient => ({ id: "i", name: "salt", nameEn: "salt", canonical: "salt", source: "creator_said", confidence: 0.9, ...x });

describe("speech layer A (rules, no AI)", () => {
  const rows = runLayerA();
  const a = summariseA(rows, [], 0);

  it("covers every group in English, Hindi and Hinglish", () => {
    expect(UTTERANCES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(UTTERANCES.map((u) => u.lang))).toEqual(new Set(["en", "hi", "hinglish"]));
    expect(new Set(UTTERANCES.map((u) => u.group)).size).toBe(7);
  });

  it("never gets a command wrong on the free path (wrong = worse than asking the AI)", () => {
    const wrong = rows.filter((r) => r.route !== "ai" && !r.ok);
    expect(wrong.map((r) => `${r.text} → ${r.actual} (wanted ${r.expected})`)).toEqual([]);
  });

  it("no false triggers from TV, chatter or nex's own voice", () => {
    expect(a.falseTriggers).toBe(0);
    expect(a.negatives).toBeGreaterThanOrEqual(10);
  });

  it("most phrases stay on the free rules", () => {
    expect(a.ruleShare).toBeGreaterThan(0.8);
  });

  it("an un-asked AI phrase is never counted as correct", () => {
    expect(a.rows.filter((r) => r.route === "ai").every((r) => !r.ok)).toBe(true);
  });
});

describe("spoken quantity answers keep the honesty the screen shows", () => {
  it("a creator's amount is said plainly, and scales", () => {
    const haldi = ing({ name: "haldi", nameEn: "turmeric", canonical: "turmeric", qty: 0.5, unit: "tsp", qtyRaw: "1/2 tsp" });
    expect(spokenAmount(haldi, 1, "indian")).not.toMatch(/about|not stated/);
    expect(spokenAmount(haldi, 2, "indian")).toMatch(/1 tsp/);
  });

  it("a 'by eye' amount is said in the creator's words, not turned into a number", () => {
    const hing = ing({ name: "hing", nameEn: "asafoetida", canonical: "asafoetida", source: "estimated_vague", qtyRaw: "a pinch", qty: 0.125, unit: "tsp" });
    expect(spokenHowMuch(hing, 1, "indian")).toBe("hing: a pinch.");
    expect(spokenAmount(hing, 2, "indian")).toMatch(/pinch.*taste/);
  });

  it("an estimate says 'about', an unstated amount says so", () => {
    expect(spokenAmount(ing({ source: "ai_estimated", qty: 1, unit: "tsp" }), 1, "indian")).toMatch(/^about /);
    expect(spokenAmount(ing({ name: "garam masala", nameEn: "garam masala", canonical: "garam masala", source: "unknown" }), 1, "indian")).toMatch(/^not stated — about ½ tsp/);
    expect(spokenAmount(ing({ source: "unknown" }), 1, "indian")).toBe("not stated — to taste");
  });
});
