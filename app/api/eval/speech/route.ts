import { evalGuard, evalMaxUsd } from "@/lib/server/evalGuard";
import { EVAL_SPEECH, getDoc, setDoc } from "@/lib/server/evalStore";
import { runSpeechA } from "@/lib/eval/speech/runA";
import { runLayerA } from "@/lib/eval/speech/layerA";
import { runClip } from "@/lib/eval/speech/runB";
import type { SpeechDoc } from "@/lib/eval/report";

export const runtime = "nodejs";
export const maxDuration = 120;

/** A tiny voice-intent call (~300 tokens in, small out). Shown before a run that asks the AI. */
const PER_AI_CALL_USD = 0.0005;

/** GET → how many phrases need the AI, and the estimated cost of asking it. */
export async function GET(request: Request) {
  const denied = evalGuard(request);
  if (denied) return denied;
  const ai = runLayerA().filter((r) => r.route === "ai").length;
  return Response.json({ aiPhrases: ai, totalUsd: ai * PER_AI_CALL_USD, maxUsd: evalMaxUsd() });
}

/**
 * POST { layer: "A", withAi: boolean, confirm } → runs speech layer A and saves it with the other speech results.
 * Rules-only is free and needs no confirm. With the AI, spend stops at EVAL_MAX_USD.
 */
export async function POST(request: Request) {
  const denied = evalGuard(request);
  if (denied) return denied;
  if ((request.headers.get("content-type") ?? "").startsWith("multipart/form-data")) return layerB(request);
  const body = (await request.json().catch(() => null)) as { layer?: string; withAi?: boolean; confirm?: boolean; runId?: string } | null;
  if (body?.layer !== "A") return Response.json({ error: "Unknown layer" }, { status: 400 });
  if (body.withAi && !body.confirm) return Response.json({ error: "Confirm the estimated cost first." }, { status: 400 });
  // "Start testing" shares one budget across recipes, cook session and speech.
  const runKey = `eval_run_${String(body.runId ?? "speecha").replace(/\W/g, "").slice(0, 40)}`;
  const spent = await getDoc<number>(runKey, 0);
  if (body.withAi && spent >= evalMaxUsd()) return Response.json({ error: `This run has spent $${spent.toFixed(3)}, at the EVAL_MAX_USD limit.` }, { status: 402 });
  const layerA = await runSpeechA(Boolean(body.withAi), evalMaxUsd() - spent);
  await setDoc(runKey, spent + layerA.aiCostUsd);
  const prev = await getDoc<SpeechDoc | null>(EVAL_SPEECH, null);
  const doc: SpeechDoc = { ...(prev ?? {}), ranAt: new Date().toISOString(), layerA, aiAsked: Boolean(body.withAi) };
  await setDoc(EVAL_SPEECH, doc);
  return Response.json(doc);
}

const MAX_CLIP = 16_000 * 2 * 20 + 1024;
const str = (v: FormDataEntryValue | null, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

/**
 * Layer B, one clip: multipart { audio (16 kHz WAV fixture), fixture, noise, expected, nexJustSaid?, runId, confirm }.
 * Sent by scripts/speech/layer-b.mjs, which estimates and asks first. The run's spend is kept server-side and
 * refused past EVAL_MAX_USD, like the recipe runs.
 */
async function layerB(request: Request) {
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!form || !(audio instanceof Blob) || audio.size < 1000 || audio.size > MAX_CLIP) return Response.json({ error: "Send one WAV clip under 20 s" }, { status: 400 });
  if (str(form.get("confirm"), 5) !== "true") return Response.json({ error: "Confirm the estimated cost first." }, { status: 400 });
  const runKey = `eval_run_${str(form.get("runId"), 40).replace(/\W/g, "") || "speechb"}`;
  const spent = await getDoc<number>(runKey, 0);
  if (spent >= evalMaxUsd()) return Response.json({ error: `This run has spent $${spent.toFixed(3)}, at the EVAL_MAX_USD limit.` }, { status: 402 });
  const row = await runClip(audio, {
    fixture: str(form.get("fixture"), 60),
    noise: str(form.get("noise"), 20),
    expected: str(form.get("expected"), 40),
    nexJustSaid: str(form.get("nexJustSaid"), 300) || null,
  });
  await setDoc(runKey, spent + row.costUsd);
  return Response.json({ row, runSpentUsd: spent + row.costUsd });
}
