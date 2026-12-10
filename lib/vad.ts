/**
 * Voice-activity detection for paid speech to text: decide from the microphone's loudness when someone is
 * speaking, so only those stretches are sent to OpenAI. Silence (and a steady exhaust fan) is never sent.
 * Pure: feed it frame loudness (RMS) with a timestamp; it says when speech starts and ends. Unit-tested.
 */
export interface VadOptions {
  /** Loudness that counts as speech is max(minStart, noiseFloor × ratio). */
  minStart?: number;
  ratio?: number;
  /** Speech must last this long to start (ms): a clatter or a click doesn't. */
  startMs?: number;
  /** Quiet this long ends the phrase (ms). */
  endMs?: number;
  /** Phrases are cut at this length (ms) and sent. */
  maxMs?: number;
  /** The first ms only learn the room's loudness (a fan that is already on). */
  calibrateMs?: number;
}

/** `noise`: the "phrase" was too steady to be speech (a fan, a running tap): drop it, it has been learned as background. */
export type VadEvent = { type: "start"; at: number } | { type: "end"; at: number; spokeMs: number; noise: boolean } | null;

export class Vad {
  private floor = 0.01; // learned background loudness
  private speaking = false;
  private loudSince: number | null = null;
  private quietSince: number | null = null;
  private startedAt = 0;
  private voicedMs = 0;
  private lastT: number | null = null;
  private firstT: number | null = null;
  private n = 0;
  private sum = 0;
  private sumSq = 0;
  readonly o: Required<VadOptions>;

  constructor(o: VadOptions = {}) {
    this.o = { minStart: 0.02, ratio: 3, startMs: 120, endMs: 800, maxMs: 15_000, calibrateMs: 500, ...o };
  }

  get isSpeaking() {
    return this.speaking;
  }
  get noiseFloor() {
    return this.floor;
  }

  /** One frame: its RMS loudness (0–1) and time in ms. Returns an event when speech starts or ends. */
  push(rms: number, t: number): VadEvent {
    const dt = this.lastT == null ? 0 : Math.max(0, t - this.lastT);
    this.lastT = t;
    this.firstT ??= t;
    if (t - this.firstT < this.o.calibrateMs) {
      this.floor = this.floor === 0.01 ? Math.max(0.002, rms) : this.floor * 0.7 + rms * 0.3;
      return null;
    }
    const startLevel = Math.max(this.o.minStart, this.floor * this.o.ratio);
    const keepLevel = startLevel * 0.6; // hysteresis: a softer word mid-phrase doesn't end it
    if (!this.speaking) {
      if (rms >= startLevel) {
        this.loudSince ??= t;
        if (t - this.loudSince >= this.o.startMs) {
          this.speaking = true;
          this.startedAt = this.loudSince;
          this.voicedMs = t - this.loudSince;
          this.quietSince = null;
          this.n = 1;
          this.sum = rms;
          this.sumSq = rms * rms;
          return { type: "start", at: this.startedAt };
        }
      } else {
        this.loudSince = null;
        // Learn the room slowly, and only from quiet frames, so speech doesn't raise the floor.
        this.floor = Math.min(0.2, this.floor * 0.95 + rms * 0.05);
      }
      return null;
    }
    this.n++;
    this.sum += rms;
    this.sumSq += rms * rms;
    if (rms >= keepLevel) {
      this.voicedMs += dt;
      this.quietSince = null;
    } else this.quietSince ??= t;
    const tooLong = t - this.startedAt >= this.o.maxMs;
    // A steady sound for over a second is not speech: stop early instead of sending 15 s of fan to the API.
    const steady = this.n >= 30 && this.cv() < 0.2;
    if ((this.quietSince != null && t - this.quietSince >= this.o.endMs) || tooLong || steady) {
      this.speaking = false;
      this.loudSince = null;
      this.quietSince = null;
      // Speech rises and falls with every syllable; a fan or tap is steady. Steady = noise: learn it, don't send it.
      const mean = this.sum / this.n;
      const noise = this.n >= 8 && this.cv() < 0.2;
      if (noise) this.floor = Math.min(0.2, Math.max(this.floor, mean));
      return { type: "end", at: t, spokeMs: this.voicedMs, noise };
    }
    return null;
  }

  /** How much the loudness varies within the current phrase (speech: a lot). */
  private cv() {
    const mean = this.sum / this.n;
    return Math.sqrt(Math.max(0, this.sumSq / this.n - mean * mean)) / Math.max(1e-6, mean);
  }

  /** Forget the current phrase (e.g. nex started talking). */
  reset() {
    this.speaking = false;
    this.loudSince = null;
    this.quietSince = null;
  }
}

export function rmsOf(samples: Float32Array): number {
  let s = 0;
  for (let i = 0; i < samples.length; i++) s += samples[i] * samples[i];
  return Math.sqrt(s / Math.max(1, samples.length));
}

/** Averages down to 16 kHz mono (speech needs no more), which keeps uploads small: ~32 KB a second. */
export function downsample(input: Float32Array, fromRate: number, toRate = 16_000): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio);
    const b = Math.min(input.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b; j++) s += input[j];
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}

/** 16-bit PCM WAV, the simplest format every transcription API accepts. */
export function encodeWav(samples: Float32Array, rate = 16_000): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return buf;
}
