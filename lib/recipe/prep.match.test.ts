import { describe, expect, it } from "vitest";
import { derivePrep, prepTaskFor } from "./prep";
import { demoRecipeById } from "@/lib/demo";
import type { Recipe } from "@/lib/types";

const tasks = derivePrep(demoRecipeById("demo") as Recipe);
describe("which prep task the cook means", () => {
  it("by what the task is about", () => {
    expect(prepTaskFor("chopped", tasks)?.kind).toBe("chop");
    expect(prepTaskFor("I've soaked the dal", tasks)?.kind).toBe("ahead");
    expect(prepTaskFor("the cooker and pan", tasks)?.kind).toBe("equipment");
    expect(prepTaskFor("tadka things lined up", tasks)?.kind).toBe("arrange");
  });
  it("never the soaking task by accident", () => {
    expect(prepTaskFor("dal", tasks)?.kind).not.toBe("ahead");
  });
});

describe("start-ahead jobs", () => {
  it("shows the same job said twice as one card", () => {
    const r = { ...(demoRecipeById("demo") as Recipe), prepAhead: ["Soak the kidney beans overnight (do this the night before).", "Do this the night before (soak overnight).", "Marinate the paneer for 30 minutes."] };
    const ahead = derivePrep(r).filter((t) => t.kind === "ahead").map((t) => t.title);
    expect(ahead).toEqual(["Soak the kidney beans overnight (do this the night before).", "Marinate the paneer for 30 minutes."]);
  });
});
