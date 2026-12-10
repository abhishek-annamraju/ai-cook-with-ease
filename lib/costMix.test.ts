import { describe, expect, it } from "vitest";
import { categoryOf, costMix } from "./costMix";

const rows = [
  { scope: "extract", recipeKey: "a", costUsd: 0.01 },
  { scope: "extract", recipeKey: "a", costUsd: 0.002 },
  { scope: "nex", recipeKey: "a", costUsd: 0.0004, channel: "voice" as const },
  { scope: "nex", recipeKey: "a", costUsd: 0.0006, channel: "voice" as const },
  { scope: "nex", recipeKey: "b", costUsd: 0.0005, channel: "text" as const },
  { scope: "rescue", recipeKey: "b", costUsd: 0.0004 },
  { scope: "modify", recipeKey: "a", costUsd: 0.002 },
  { scope: "translate", recipeKey: null, costUsd: 0.0003 },
];

describe("costMix", () => {
  it("maps scopes (and the chat channel) to categories", () => {
    expect(categoryOf({ scope: "nex", recipeKey: null, costUsd: 0, channel: "voice" })).toBe("qaVoice");
    expect(categoryOf({ scope: "nex", recipeKey: null, costUsd: 0 })).toBe("qaText");
    expect(categoryOf({ scope: "dadi", recipeKey: null, costUsd: 0, channel: "voice" })).toBe("qaVoice");
    expect(categoryOf({ scope: "intent", recipeKey: null, costUsd: 0, channel: "voice" })).toBe("voiceIntent");
    expect(categoryOf({ scope: "unknown", recipeKey: null, costUsd: 0 })).toBe("other");
  });
  it("totals the mix, splits per recipe and averages per question", () => {
    const m = costMix(rows);
    expect(m.total).toBeCloseTo(0.0162);
    expect(m.mix.parsing).toEqual({ usd: 0.012, calls: 2 });
    expect(m.mix.qaVoice.calls).toBe(2);
    expect(m.perQuestion.voice).toBeCloseTo(0.0005);
    expect(m.perQuestion.text).toBeCloseTo(0.0005);
    expect(m.perRecipe.map((r) => r.recipeKey)).toEqual(["a", "b"]);
    expect(m.perRecipe[0].by.versions.usd).toBeCloseTo(0.002);
    expect(m.perRecipe[1].by.help.calls).toBe(1);
  });
});
