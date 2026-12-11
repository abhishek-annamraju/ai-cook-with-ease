import "server-only";
import { runTagged, type SinkRow } from "@/lib/telemetry/aiLog";
import { POST as stt } from "@/app/api/stt/route";
import { routePhrase } from "@/lib/voiceRoute";
import { labelOf } from "./layerA";
import { heardText } from "@/lib/heard";
import { askIntent, labelOfIntent } from "./runA";

export interface RowB {
  fixture: string;
  noise: string;
  heard: string;
  /** What speech to text returned before the confidence rule, and how sure it was. */
  raw?: string;
  confidence?: number | null;
  actual: string;
  route: "rule" | "skip" | "ai" | "none";
  detected: boolean;
  intentOk: boolean;
  ms: number | null;
  costUsd: number;
}

const ITEMS = ["salt", "haldi", "water", "hing", "jeera", "ghee"];

/**
 * One audio clip through the app's real hearing path, in-process and tagged "eval": OpenAI speech to text
 * (/api/stt), then the on-device router, then the AI intent if the router hands it over.
 * The clip is a synthetic test fixture; it is forwarded and dropped like any other, never stored.
 */
export async function runClip(audio: Blob, fx: { fixture: string; noise: string; expected: string; nexJustSaid?: string | null }): Promise<RowB> {
  const sink: SinkRow[] = [];
  const t = Date.now();
  let heard = "";
  let raw = "";
  let confidence: number | null = null;
  let actual = "none";
  let route: RowB["route"] = "none";
  await runTagged(
    "eval",
    async () => {
      const form = new FormData();
      form.set("audio", audio, "speech.wav");
      form.set("lang", "en");
      form.set("hints", "salt, haldi, hing, jeera, ghee, dal tadka");
      const res = await stt(new Request("http://eval.local/api/stt", { method: "POST", headers: { "x-forwarded-for": "eval-speech" }, body: form }));
      const j = (await res.json().catch(() => ({}))) as { text?: string; confidence?: number | null; error?: string };
      if (!res.ok) {
        actual = `error: ${j.error ?? res.status}`;
        return;
      }
      // The same rule as the cook page: an unsure transcript (noise "heard" as words) is dropped.
      heard = heardText(j);
      raw = (j.text ?? "").trim();
      confidence = j.confidence ?? null;
      if (!heard) return;
      const now = Date.now();
      const r = routePhrase(heard, { now, lastSpoken: fx.nexJustSaid ? { text: fx.nexJustSaid, at: now - 1_500 } : null, items: ITEMS });
      if (r.via === "device") {
        route = "rule";
        actual = labelOf(r.command);
      } else if (r.via === "skip") {
        route = "skip";
        actual = "skip";
      } else {
        route = "ai";
        const out = (await (await askIntent(heard)).json().catch(() => ({}))) as { action?: string; item?: string | null; number?: number | null };
        actual = labelOfIntent(out);
      }
    },
    `eval-speech-b:${fx.fixture}`,
    sink,
  );
  const e = fx.expected;
  const intentOk =
    e === "none"
      ? actual === "none" || actual === "skip"
      : actual === e || (e.startsWith("howMuch:") && actual.startsWith("howMuch:") && actual.includes(e.split(":")[1].slice(0, 4)));
  return {
    fixture: fx.fixture,
    noise: fx.noise,
    heard,
    raw,
    confidence,
    actual,
    route,
    detected: Boolean(heard),
    intentOk,
    ms: Date.now() - t,
    costUsd: sink.reduce((s, x) => s + Number(x.costUsd || 0), 0),
  };
}
