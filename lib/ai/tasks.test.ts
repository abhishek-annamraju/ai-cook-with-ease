import { describe, expect, it } from "vitest";
import { AI_TASKS, MODEL_CHOICES, cleanSettings, taskById } from "./tasks";

describe("AI task settings", () => {
  it("understanding the cook defaults to the cheapest Claude and only offers the two cheapest models", () => {
    for (const id of ["voiceIntent", "chat"]) {
      const t = taskById(id)!;
      expect(t.defaultChoice).toBe("anthropic:claude-haiku-5-5");
      expect(t.options).toEqual(["anthropic:claude-haiku-5-5", "openai:gpt-5.4-nano"]);
    }
  });

  it("every option names a real model choice", () => {
    for (const t of AI_TASKS) for (const o of t.options) expect(MODEL_CHOICES.some((c) => c.id === o)).toBe(true);
  });

  it("drops unknown tasks, unknown models and models not allowed for a task", () => {
    expect(cleanSettings({ parsing: "anthropic:claude-opus-5-5", chat: "anthropic:claude-opus-5-5", nope: "x", rescue: "made-up", gate: "auto" })).toEqual({
      parsing: "anthropic:claude-opus-5-5",
      gate: "auto",
    });
    expect(cleanSettings(null)).toEqual({});
    expect(cleanSettings("x")).toEqual({});
  });
});
