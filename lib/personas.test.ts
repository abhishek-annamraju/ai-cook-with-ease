import { describe, expect, it } from "vitest";
import { cleanName, nameKey, recommendedPlan } from "./personas";

describe("personas", () => {
  it("suggests the plan that fits", () => {
    expect(recommendedPlan("helper")).toBe("household");
    expect(recommendedPlan("family", ["everyday"])).toBe("pro");
    expect(recommendedPlan("solo", ["everyday", "snacks"])).toBe("free");
    expect(recommendedPlan("solo", ["healthy"])).toBe("pro");
    expect(recommendedPlan("abroad")).toBe("pro");
    expect(recommendedPlan(null, ["helper"])).toBe("household");
    expect(recommendedPlan(undefined)).toBe("free");
  });
  it("finds a cook by name however it's typed", () => {
    expect(nameKey("  Abhishek  K. ")).toBe(nameKey("abhishek k"));
    expect(nameKey("ABHISHEK")).toBe("abhishek");
    expect(nameKey("राधा")).toBe("राधा");
    expect(cleanName("  Radha   Devi  ")).toBe("Radha Devi");
    expect(cleanName("x".repeat(50))).toHaveLength(30);
  });
});
