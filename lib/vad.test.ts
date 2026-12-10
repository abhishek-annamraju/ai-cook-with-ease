import { describe, expect, it } from "vitest";
import { Vad, downsample, encodeWav, rmsOf } from "./vad";

/** Speech rises and falls with each syllable; SPEECH(x) is a speech-like pattern around loudness x. */
const SPEECH = (x: number) => -x;
const WAVE = [0.6, 1.4, 1, 1.8, 0.8, 1.2];

/** Feeds frames every 40 ms: [loudness, how many frames] (negative = speech-like around that level). Events; "noise" marks a dropped steady sound. */
function run(v: Vad, plan: Array<[number, number]>) {
  const events: string[] = [];
  let t = 0;
  for (const [level, n] of plan)
    for (let i = 0; i < n; i++) {
      const rms = level < 0 ? -level * WAVE[i % WAVE.length] : level;
      const e = v.push(rms, t);
      if (e) events.push(e.type === "end" && e.noise ? "noise" : e.type);
      t += 40;
    }
  return events;
}

describe("voice activity detection", () => {
  it("never fires on silence or a steady fan", () => {
    expect(run(new Vad(), [[0.002, 200]])).toEqual([]);
    expect(run(new Vad(), [[0.03, 400]])).toEqual([]); // a fan already on is learned while calibrating
  });

  it("drops a fan switched on later, and learns it", () => {
    const v = new Vad();
    expect(run(v, [[0.003, 50], [0.05, 60], [0.05, 200]])).toEqual(["start", "noise"]);
    expect(run(v, [[0.05, 200]])).toEqual([]);
  });

  it("finds a phrase and its end", () => {
    expect(run(new Vad(), [[0.003, 50], [SPEECH(0.1), 30], [0.003, 30]])).toEqual(["start", "end"]);
  });

  it("ignores a short clatter", () => {
    expect(run(new Vad(), [[0.003, 50], [0.2, 2], [0.003, 50]])).toEqual([]);
  });

  it("keeps a phrase together across a short pause", () => {
    expect(run(new Vad(), [[0.003, 50], [SPEECH(0.1), 15], [0.003, 10], [SPEECH(0.1), 15], [0.003, 30]])).toEqual(["start", "end"]);
  });

  it("cuts very long speech so it is sent in pieces", () => {
    expect(run(new Vad({ maxMs: 2000 }), [[0.003, 50], [SPEECH(0.1), 120]]).filter((e) => e === "end").length).toBeGreaterThanOrEqual(2);
  });

  it("speech over a loud fan still counts", () => {
    expect(run(new Vad(), [[0.03, 300], [SPEECH(0.15), 30], [0.03, 40]])).toEqual(["start", "end"]);
  });
});

describe("audio helpers", () => {
  it("measures loudness", () => {
    expect(rmsOf(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5);
  });
  it("downsamples 48 kHz to 16 kHz", () => {
    expect(downsample(new Float32Array(48_000), 48_000).length).toBe(16_000);
  });
  it("writes a valid WAV header", () => {
    const b = encodeWav(new Float32Array(16_000));
    const v = new DataView(b);
    expect(String.fromCharCode(...new Uint8Array(b, 0, 4))).toBe("RIFF");
    expect(v.getUint32(24, true)).toBe(16_000);
    expect(b.byteLength).toBe(44 + 32_000);
  });
});
