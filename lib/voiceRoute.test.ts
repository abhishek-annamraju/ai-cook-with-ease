import { describe, expect, it } from "vitest";
import { echoOf, namesSomething, routePhrase } from "./voiceRoute";

const now = 1_000_000;

describe("voice orchestrator", () => {
  it("handles known phrases on the device (free)", () => {
    for (const t of ["let's go ahead", "chalo", "next", "serves 6", "go back"]) expect(routePhrase(t, { now }).via).toBe("device");
  });

  it("ticks on the device when the item is on screen", () => {
    const r = routePhrase("got the jeera", { items: ["Jeera (cumin)", "Haldi (turmeric)"], now });
    expect(r.via).toBe("device");
    expect(routePhrase("got the cumin", { items: ["Jeera (cumin)"], now }).via).toBe("device");
    expect(routePhrase("chopping done", { items: ["Chop the onions"], now }).via).not.toBe("ai");
  });

  it("asks the AI when a tick names nothing on screen", () => {
    expect(routePhrase("got the masala box", { items: ["Jeera (cumin)", "Haldi (turmeric)"], now })).toMatchObject({ via: "ai" });
  });

  it("asks the AI for natural phrases it doesn't know", () => {
    expect(routePhrase("can we make it lighter on the stomach", { now }).via).toBe("ai");
    expect(routePhrase("sounds good keep it moving", { now }).via).toBe("ai");
  });

  it("skips filler, single words and long chatter", () => {
    expect(routePhrase("hmm okay", { now }).via).toBe("skip");
    expect(routePhrase("banana", { now }).via).toBe("skip");
    expect(routePhrase("so I told her that the meeting on Tuesday was moved and she said that was fine but then the client called again and we had to redo the whole thing from scratch", { now }).via).toBe("skip");
    expect(routePhrase("   ", { now }).via).toBe("skip");
  });

  it("skips nex's own voice coming back through the mic", () => {
    const lastSpoken = { text: "Step 2. Add the onions and fry till golden.", at: now - 2000 };
    expect(routePhrase("add the onions and fry till golden", { lastSpoken, now })).toMatchObject({ via: "skip", reason: "echo of nex" });
    expect(routePhrase("how long do I fry the onions", { lastSpoken, now }).via).not.toBe("skip");
    expect(echoOf("fry till golden", "Fry till golden.")).toBe(1);
  });

  it("doesn't pay twice for the same words, and keeps to a per-minute budget", () => {
    const text = "can we make it lighter";
    expect(routePhrase(text, { recentAi: [{ text, at: now - 3000 }], now })).toMatchObject({ via: "skip", reason: "just asked" });
    const recentAi = Array.from({ length: 8 }, (_, i) => ({ text: `phrase ${i}`, at: now - i * 1000 }));
    expect(routePhrase("could you sort out something for my kid", { recentAi, now })).toMatchObject({ via: "skip" });
    expect(routePhrase("could you sort out something for my kid", { recentAi: recentAi.map((r) => ({ ...r, at: now - 90_000 })), now }).via).toBe("ai");
  });

  it("matches word stems loosely", () => {
    expect(namesSomething("the chopping", ["Chop onions"])).toBe(true);
    expect(namesSomething("the masala box", ["Jeera"])).toBe(false);
  });
});

describe("voice orchestrator: long phrases", () => {
  it("lets the AI confirm a command word inside a long sentence", () => {
    expect(routePhrase("and then my cousin said we should go to the next wedding in Pune together with everyone", { now: 1 })).toMatchObject({ via: "ai", reason: "long phrase, confirm" });
  });
});

describe("voice orchestrator: corrections", () => {
  const now = 5_000_000;
  it("routes 'no no, I meant…' right after an action to the fixer", () => {
    for (const t of ["no no", "not that", "no, I meant simple words", "galat hai", "that's wrong", "nahi nahi, jeera tick karo", "I said ingredients", "undo that", "no that's not what I wanted", "galat"]) {
      expect(routePhrase(t, { lastActionAt: now - 5000, now }).via, t).toBe("fix");
    }
  });
  it("doesn't treat requests that start with 'no' as corrections", () => {
    expect(routePhrase("no onion garlic", { lastActionAt: now - 5000, now })).toMatchObject({ via: "device" });
    expect(routePhrase("pyaaz nahi hai", { lastActionAt: now - 5000, now })).toMatchObject({ via: "device" });
  });
  it("only counts soon after an action", () => {
    expect(routePhrase("no no", { lastActionAt: now - 60_000, now }).via).not.toBe("fix");
    expect(routePhrase("not that", { now }).via).not.toBe("fix");
  });
});

describe("echo vs the cook repeating nex's suggestion", () => {
  it("only counts as echo right after nex stops", () => {
    const lastSpoken = { text: 'Tick them as you go, or ask me "what do I need?"', at: 1_000_000 };
    expect(routePhrase("what do I need", { lastSpoken, now: 1_001_000 }).via).toBe("skip");
    expect(routePhrase("what do I need", { lastSpoken, now: 1_004_000 }).via).toBe("device");
  });
});

describe("phrases cut by a pause", () => {
  it("knows when a phrase stops mid-thought", async () => {
    const { isDangling } = await import("./voiceRoute");
    for (const t of ["I don't have", "add the", "how much", "mere paas", "can I use", "we need some", "I want to use"]) expect(isDangling(t), t).toBe(true);
    for (const t of ["next", "I don't have turmeric", "turmeric powder", "serves 4", "no", "done"]) expect(isDangling(t), t).toBe(false);
  });
});

describe("corrections aren't held back", () => {
  it("'no no' is complete", async () => {
    const { isDangling } = await import("./voiceRoute");
    expect(isDangling("no no")).toBe(false);
    expect(isDangling("nahi nahi")).toBe(false);
    expect(isDangling("what do I need")).toBe(false);
  });
});
