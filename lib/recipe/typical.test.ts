import { describe, expect, it } from "vitest";
import { typicalAmount } from "./typical";
describe("typical amounts for unstated quantities", () => {
  it("gives a sensible estimate, never 'amount?'", () => {
    expect(typicalAmount({ name: "hara dhaniya", nameEn: "coriander leaves" })).toBe("a small handful");
    expect(typicalAmount({ name: "kadi patta" })).toBe("a sprig");
    expect(typicalAmount({ name: "namak", nameEn: "salt" })).toBe("to taste");
    expect(typicalAmount({ name: "something rare" })).toBe("as needed");
  });
});
