import { describe, expect, it } from "vitest";
import { GOLDEN, applyOverride, openQuestions } from "./golden";

const byId = (id: string) => GOLDEN.find((c) => c.id === id)!;

describe("golden set", () => {
  it("has the 5 videos and the refusal case, in slot order", () => {
    expect(GOLDEN.map((c) => c.id)).toEqual(["v1-manjula-poha", "v2-nisha-veg-poha", "v3-hebbars-dal-tadka", "v4-kabitas-poha-nashta", "v5-hebbars-pani-puri", "r1-refusal"]);
    expect(byId("v3-hebbars-dal-tadka").whistles).toBe(5);
    expect(byId("r1-refusal").expectRefusal).toBe(true);
    expect(byId("v5-hebbars-pani-puri").ingredients.filter((g) => g.name === "salt")).toHaveLength(3); // one per component
  });
  it("lists what still needs ground truth", () => {
    expect(openQuestions(byId("v1-manjula-poha"))).toEqual(expect.arrayContaining(["uploadDate", "step timestamps", "ingredient: garam masala"]));
    expect(openQuestions(byId("r1-refusal"))).toEqual(expect.arrayContaining(["url"]));
  });
  it("merges the editor's answers", () => {
    const v1 = applyOverride(byId("v1-manjula-poha"), { uploadDate: "2009-05-01", stepTimestamps: { "1": 12 }, verifyAnswers: { "garam masala": { present: false } } });
    expect(v1.uploadDate).toBe("2009-05-01");
    expect(v1.steps[0].timestampSec).toBe(12);
    expect(v1.ingredients.some((g) => g.name === "garam masala")).toBe(false);
    expect(openQuestions(v1)).not.toContain("uploadDate");
    const v4 = applyOverride(byId("v4-kabitas-poha-nashta"), { steps: [{ text: "Soak the poha", keywords: ["poha", "soak"] }] });
    expect(v4.steps).toHaveLength(1);
    expect(openQuestions(v4)).not.toContain("steps");
    expect(byId("v1-manjula-poha").uploadDate).toBeNull(); // the files themselves never change
  });
});
