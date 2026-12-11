import { describe, expect, it } from "vitest";
import { nextListenLang } from "./listenLang";
import { hindiShare } from "./recipe/english";

describe("auto listening language", () => {
  it("switches to Hindi only on a clear pattern", () => {
    expect(nextListenLang("en-IN", [0.9])).toBe("en-IN");
    expect(nextListenLang("en-IN", [0.9, 0.8, 0.1, 0.95])).toBe("hi-IN");
    expect(nextListenLang("hi-IN", [0.1, 0, 0.2, 0.9])).toBe("en-IN");
    expect(nextListenLang("hi-IN", [0.9, 0.8, 0.9])).toBe("hi-IN");
  });
  it("measures how Hindi a phrase is", () => {
    expect(hindiShare("dhaniya nahi hai")).toBeGreaterThanOrEqual(0.6);
    expect(hindiShare("धनिया नहीं है")).toBe(1);
    expect(hindiShare("add the onions now")).toBe(0);
  });
});
