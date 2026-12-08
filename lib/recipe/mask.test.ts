import { describe, expect, it } from "vitest";
import { maskNumbers, unmaskNumbers } from "./mask";

describe("number masking for translation", () => {
  it("round-trips", () => {
    const { masked, nums } = maskNumbers("Add 2 cups water and cook for 3 whistles, ½ tsp salt");
    expect(masked.replace(/⟦\d+⟧/g, "")).not.toMatch(/[0-9½]/);
    expect(unmaskNumbers("⟦1⟧ कप पानी डालें, ⟦2⟧ सीटी, ⟦3⟧ चम्मच नमक", nums)).toBe("2 कप पानी डालें, 3 सीटी, ½ चम्मच नमक");
  });
  it("rejects translations that drop or invent numbers", () => {
    const { nums } = maskNumbers("Add 2 cups water for 3 whistles");
    expect(unmaskNumbers("⟦1⟧ कप पानी", nums)).toBeNull();
    expect(unmaskNumbers("⟦1⟧ कप पानी 5 मिनट ⟦2⟧", nums)).toBeNull();
  });
});
