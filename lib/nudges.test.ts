import { describe, expect, it } from "vitest";
import { mealFor, pickForMeal, upcomingFestival, weatherNudge } from "./nudges";

describe("nudges", () => {
  it("finds the next festival within the window", () => {
    expect(upcomingFestival(new Date("2026-12-20T10:00:00"))?.name).toBe("Christmas");
    expect(upcomingFestival(new Date("2026-12-26T10:00:00"), 21, "Punjab")?.name).toBe("Lohri");
    expect(upcomingFestival(new Date("2026-06-01T10:00:00"))).toBeNull();
  });
  it("maps hours to meals and picks recipes", () => {
    expect(mealFor(8)).toBe("breakfast");
    expect(mealFor(21)).toBe("dinner");
    const picks = pickForMeal([{ title: "Kanda Poha", tags: [] }, { title: "Rajma", tags: ["curry"] }], "breakfast");
    expect(picks.map((p) => p.title)).toEqual(["Kanda Poha"]);
  });
  it("weather", () => {
    expect(weatherNudge(25, true).ideas).toContain("pakode");
    expect(weatherNudge(38, false).line).toMatch(/hot/);
  });
});
