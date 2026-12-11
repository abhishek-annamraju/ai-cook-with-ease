import { evalGuard, evalMaxUsd } from "@/lib/server/evalGuard";
import { EVAL_SPEECH, getDoc, setDoc } from "@/lib/server/evalStore";
import { runSpeechA } from "@/lib/eval/speech/runA";
import { runLayerA } from "@/lib/eval/speech/layerA";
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
  const body = (await request.json().catch(() => null)) as { layer?: string; withAi?: boolean; confirm?: boolean } | null;
  if (body?.layer !== "A") return Response.json({ error: "Unknown layer" }, { status: 400 });
  if (body.withAi && !body.confirm) return Response.json({ error: "Confirm the estimated cost first." }, { status: 400 });
  const layerA = await runSpeechA(Boolean(body.withAi), evalMaxUsd());
  const prev = await getDoc<SpeechDoc | null>(EVAL_SPEECH, null);
  const doc: SpeechDoc = { ...(prev ?? {}), ranAt: new Date().toISOString(), layerA, aiAsked: Boolean(body.withAi) };
  await setDoc(EVAL_SPEECH, doc);
  return Response.json(doc);
}
