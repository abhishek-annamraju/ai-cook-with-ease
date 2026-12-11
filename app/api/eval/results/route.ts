import { evalGuard, evalMaxUsd } from "@/lib/server/evalGuard";
import { getOverrides, loadGolden, saveOverride } from "@/lib/server/golden";
import { EVAL_CHECKLIST, EVAL_RESULTS, EVAL_SPEECH, getDoc, setDoc } from "@/lib/server/evalStore";
import { GOLDEN, openQuestions, type GoldenOverride } from "@/lib/eval/golden";
import { PRICING_LAST_CHECKED } from "@/config/pricing";

export const runtime = "nodejs";

/** Everything the /test tab shows: golden set (with overrides), last results, speech results, manual checklist. */
export async function GET(request: Request) {
  const denied = evalGuard(request);
  if (denied) return denied;
  const golden = await loadGolden();
  return Response.json({
    golden: golden.map((c) => ({ ...c, openQuestions: openQuestions(c) })),
    overrides: await getOverrides(),
    results: await getDoc(EVAL_RESULTS, {}),
    speech: await getDoc(EVAL_SPEECH, null),
    checklist: await getDoc(EVAL_CHECKLIST, {}),
    pricingLastChecked: PRICING_LAST_CHECKED,
    maxUsd: evalMaxUsd(),
  });
}

/** PUT { kind: "override", caseId, value } | { kind: "checklist", value } | { kind: "speech", value } */
export async function PUT(request: Request) {
  const denied = evalGuard(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as { kind?: string; caseId?: string; value?: unknown } | null;
  if (body?.kind === "override" && GOLDEN.some((c) => c.id === body.caseId) && body.value && typeof body.value === "object") {
    await saveOverride(body.caseId!, body.value as GoldenOverride);
    return Response.json({ ok: true });
  }
  if (body?.kind === "checklist" && body.value && typeof body.value === "object") {
    await setDoc(EVAL_CHECKLIST, body.value);
    return Response.json({ ok: true });
  }
  if (body?.kind === "speech" && body.value && typeof body.value === "object") {
    await setDoc(EVAL_SPEECH, body.value);
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Bad request" }, { status: 400 });
}
