import { describe, expect, it } from "vitest";
import { classifyLink, formatTimestamp, parseChapters } from "./youtube";

describe("classifyLink", () => {
  const id = "dQw4w9WgXcQ";
  it.each([
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}&feature=share`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}?si=abc`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube.com/live/${id}`,
    `youtube.com/watch?v=${id}`,
    `https://music.youtube.com/watch?v=${id}`,
  ])("canonicalises %s", (url) => {
    const r = classifyLink(url);
    expect(r.kind).toBe("youtube");
    if (r.kind === "youtube") {
      expect(r.videoId).toBe(id);
      expect(r.canonicalUrl).toBe(`https://www.youtube.com/watch?v=${id}`);
    }
  });
  it("reads start times", () => {
    const r = classifyLink(`https://youtu.be/${id}?t=95`);
    expect(r.kind === "youtube" && r.startSec).toBe(95);
    const r2 = classifyLink(`https://www.youtube.com/watch?v=${id}&t=1m30s`);
    expect(r2.kind === "youtube" && r2.startSec).toBe(90);
  });
  it("flags shorts", () => {
    const r = classifyLink(`https://www.youtube.com/shorts/${id}`);
    expect(r.kind === "youtube" && r.isShort).toBe(true);
  });
  it("routes instagram and web links", () => {
    expect(classifyLink("https://www.instagram.com/reel/Cxyz123/").kind).toBe("instagram");
    expect(classifyLink("https://www.indianhealthyrecipes.com/dal-tadka/").kind).toBe("web");
  });
  it("rejects junk and playlists", () => {
    expect(classifyLink("").kind).toBe("invalid");
    expect(classifyLink("not a link").kind).toBe("invalid");
    expect(classifyLink("https://www.youtube.com/@somechannel").kind).toBe("invalid");
    expect(classifyLink("https://youtu.be/short").kind).toBe("invalid");
    expect(classifyLink("javascript:alert(1)").kind).toBe("invalid");
  });
});

describe("chapters", () => {
  it("parses description chapters", () => {
    const ch = parseChapters("Ingredients below\n0:00 Intro\n1:20 Masala\n05:45 Tadka\n1:02:03 Serving");
    expect(ch).toEqual([
      { title: "Intro", startSec: 0 },
      { title: "Masala", startSec: 80 },
      { title: "Tadka", startSec: 345 },
      { title: "Serving", startSec: 3723 },
    ]);
  });
  it("ignores a single timestamp or ones not starting at 0:00", () => {
    expect(parseChapters("2:00 tadka")).toEqual([]);
    expect(parseChapters("1:00 a\n2:00 b")).toEqual([]);
  });
  it("formats timestamps", () => {
    expect(formatTimestamp(75)).toBe("1:15");
    expect(formatTimestamp(3723)).toBe("1:02:03");
  });
});

describe("step clips", () => {
  it("runs from a step's time to the next step's, within 5 s – 3 min", async () => {
    const { stepClipRange, youtubeEmbed } = await import("./youtube");
    const steps = [{ timestampSec: 10 }, { timestampSec: null }, { timestampSec: 42 }, { timestampSec: 43 }, { timestampSec: 600 }];
    expect(stepClipRange(steps, 0)).toEqual({ start: 10, end: 42 });
    expect(stepClipRange(steps, 1)).toBeNull();
    expect(stepClipRange(steps, 2)).toEqual({ start: 42, end: 47 });
    expect(stepClipRange(steps, 3)).toEqual({ start: 43, end: 223 });
    expect(stepClipRange(steps, 4)).toEqual({ start: 600, end: 660 });
    expect(youtubeEmbed("abc", 10, { endSec: 42, muted: true })).toContain("start=10&end=42&mute=1");
  });
});
