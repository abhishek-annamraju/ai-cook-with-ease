import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { checkSpeakable, ttsChecks } from "./ttsCheck";
import { GOLDEN } from "./golden";
import { speakable } from "@/lib/speakText";

describe("read-aloud text (§5.4)", () => {
  it("fractions and spoons are said as words, in English and Hindi", () => {
    expect(speakable("1/4 tsp hing")).toBe("a quarter of a teaspoon hing");
    expect(speakable("1 1/2 cups water")).toMatch(/^1 and a half cups water/);
    expect(speakable("1/2 tsp haldi", "hi")).toBe("आधा छोटा चम्मच haldi");
    expect(speakable("1 1/2 cup water", "hi")).toBe("डेढ़ कप water");
    expect(checkSpeakable("Add 1/3 cup curd")).toBeNull();
  });

  it("flags what a voice would read badly", () => {
    expect(checkSpeakable("")).toBe("empty");
    expect(checkSpeakable("⟦✓⟧")).toBe("empty");
    expect(checkSpeakable("2 cups water", "hi")).toBeNull(); // "कप", not "cups"
  });

  it("every golden step and stated amount is speakable", () => {
    const r = ttsChecks(GOLDEN, {});
    expect(r.steps).toBeGreaterThan(100);
    expect(r.issues).toEqual([]);
  });
});
