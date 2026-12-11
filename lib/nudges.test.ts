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
  it("weather, at the right time of day", () => {
    expect(weatherNudge(25, true, 17).ideas).toContain("pakode"); // rainy evening snack
    expect(weatherNudge(38, false, 13).line).toMatch(/hot/);
    expect(weatherNudge(16, false, 8).part).toBe("breakfast");
  });
  it("late at night it suggests quick snacks, not a full meal", () => {
    for (const h of [23, 0, 2, 4]) {
      const n = weatherNudge(16, false, h);
      expect(n.part).toBe("lateNight");
      expect(n.ideas).toContain("masala maggi");
      expect(n.ideas).not.toContain("rajma chawal");
    }
    expect(weatherNudge(16, false, 21).part).toBe("dinner");
  });
});
