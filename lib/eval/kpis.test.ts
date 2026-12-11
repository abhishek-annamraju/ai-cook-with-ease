import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { kpis } from "./kpis";
import { GOLDEN } from "./golden";
import { runLayerA } from "./speech/layerA";
import { summariseA } from "./speech/metrics";

describe("KPI board", () => {
  it("with nothing run, nothing is a pass", () => {
    const k = kpis(GOLDEN, {}, null);
    expect(k.filter((x) => x.state === "pass" && x.id !== "tts")).toEqual([]); // read-aloud is checked without a run
    expect(k.find((x) => x.id === "usable")?.state).toBe("not run");
    expect(k.find((x) => x.id === "cost")?.value).toBe("–");
  });

  it("voice KPIs come from the speech run; un-asked AI phrases pull accuracy down", () => {
    const layerA = summariseA(runLayerA(), [], 0);
    const k = kpis(GOLDEN, {}, { ranAt: "x", aiAsked: false, layerA });
    const intent = k.find((x) => x.id === "intent")!;
    expect(intent.state).not.toBe("not run");
    expect(intent.hint).toMatch(/AI not asked/);
    expect(k.find((x) => x.id === "false")?.state).toBe("pass");
  });

  it("noise that gets sent to speech to text is a fail, even with no action", () => {
    const k = kpis(GOLDEN, {}, { ranAt: "x", layerA: summariseA([], [], 0), layerB: { note: "", rows: [], browser: { ranAt: "x", rows: [], noiseOnly: { seconds: 30, sttCalls: 2, triggers: 0 } } } });
    expect(k.find((x) => x.id === "noise")?.state).toBe("fail");
  });
});
