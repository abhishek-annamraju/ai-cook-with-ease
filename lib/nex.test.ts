import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { demoRecipeById } from "./demo";
import { CHAT_MOODS, ERROR_MOOD, NEX_MOODS, POSES, RESCUE_MOOD, STAGE_MOOD, moodForHour, moodForStep, moodFromText, nexPose } from "./nex";

describe("nex poses", () => {
  it("every pose has an image", () => {
    const files = new Set(Object.values(POSES).flat());
    for (const f of files) expect(existsSync(join(process.cwd(), "public/nex", `${f}.webp`)), f).toBe(true);
  });
  it("every mood used by the app exists", () => {
    for (const m of [...Object.values(STAGE_MOOD), ...Object.values(ERROR_MOOD), ...Object.values(RESCUE_MOOD), ...CHAT_MOODS]) expect(NEX_MOODS).toContain(m);
  });
  it("picks a stable variant per seed", () => {
    expect(nexPose("happy", 3)).toBe(nexPose("happy", 3));
    const seen = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((s) => nexPose("happy", s)));
    expect(seen.size).toBeGreaterThan(1); // varies across steps
  });
});

describe("moodForStep", () => {
  const dal = demoRecipeById("demo")!;
  const n = dal.steps.length;
  it("matches the technique of each step", () => {
    expect(dal.steps.map((s) => moodForStep(s, n))).toEqual(["waiting", "time", "hot", "tossing", "lid", "serving"]);
  });
  it("reads the words when there's no cue", () => {
    expect(moodForStep({ idx: 2, text: "Finely chop the onions", visualCueId: null, flame: null }, 6)).toBe("chopping");
    expect(moodForStep({ idx: 5, text: "Garnish with coriander and serve hot", visualCueId: null, flame: null }, 6)).toBe("serving");
    expect(moodForStep({ idx: 0, text: "Get everything ready", visualCueId: null, flame: null }, 6)).toBe("stepOne");
  });
});

describe("other moods", () => {
  it("greets by time and reads replies", () => {
    expect(moodForHour(8)).toBe("hello");
    expect(moodForHour(23)).toBe("sleepy");
    expect(moodFromText("Turn off the flame now")).toBe("alarm");
    expect(moodFromText("Use oil instead of ghee")).toBe("tip");
  });
});
