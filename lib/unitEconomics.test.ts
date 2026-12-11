import { describe, expect, it } from "vitest";
import { DEFAULT_ASSUMPTIONS, unitEconomics } from "./unitEconomics";

describe("illustrative unit economics", () => {
  const r = unitEconomics({ ...DEFAULT_ASSUMPTIONS, aiCostPerRecipe: 1.4 });
  it("adds up the funnel", () => {
    expect(r.funnel.paid).toBe(300);
    expect(r.funnel.household).toBe(45);
    expect(r.funnel.pro).toBe(255);
    expect(r.funnel.imports).toBe(40000);
    expect(r.funnel.sponsoredImpressions).toBe(10000 * 6); // on by default for every plan
  });
  it("computes revenue, AI cost and margin", () => {
    expect(r.revenue.subscriptions).toBe(255 * 110 + 45 * 199);
    expect(r.revenue.affiliate).toBeCloseTo(800 * 0.1 * 600 * 0.03);
    expect(r.aiCost).toBeCloseTo(40000 * 0.6 * 1.4); // 40% of imports hit the cache
    expect(r.grossMargin).toBeCloseTo((r.totalRevenue - 40000 * 0.6 * 1.4) / r.totalRevenue);
    expect(r.breakEvenConversion).toBeGreaterThan(0);
  });
});
