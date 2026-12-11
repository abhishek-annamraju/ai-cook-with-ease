import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { purposeOf, statusOf, runTagged, currentTag } from "./aiLog";

describe("AI call telemetry", () => {
  it("names what each call was for", () => {
    expect(purposeOf("extract", "extract_recipe.v2")).toBe("extract");
    expect(purposeOf("extract", "is_cooking_video.v1")).toBe("refusal_gate");
    expect(purposeOf("extract", "eli5_and_cues.v2")).toBe("postprocess");
    expect(purposeOf("extract", "translate_names.v1")).toBe("translate");
    expect(purposeOf("modify", "modifier.v1")).toBe("modifier");
    expect(purposeOf("nex", "nex_persona.v2")).toBe("qa");
    expect(purposeOf("stt", "stt.gpt-4o-transcribe")).toBe("stt");
  });
  it("separates provider refusals (billing, quota) from plain errors and timeouts", () => {
    expect(statusOf(null, 402)).toEqual({ status: "provider_error", errorCode: "402" });
    expect(statusOf(new Error("gemini API error 402: RESOURCE_EXHAUSTED Your prepayment credits are depleted"))).toMatchObject({ status: "provider_error", errorCode: "402" });
    expect(statusOf(Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }))).toMatchObject({ status: "timeout" });
    expect(statusOf(new Error("openai API error 500"))).toMatchObject({ status: "error", errorCode: "500" });
  });
  it("tags evaluation calls so they never count as real use", () => {
    expect(currentTag()).toBe("prod");
    expect(runTagged("eval", () => currentTag())).toBe("eval");
  });
});
