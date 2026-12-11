import { evalGuard, evalMaxUsd } from "@/lib/server/evalGuard";
import { loadGolden } from "@/lib/server/golden";
import { EVAL_RESULTS, getDoc, setDoc } from "@/lib/server/evalStore";
import { runCase, type CaseRun } from "@/lib/eval/runCase";
import { runSession } from "@/lib/eval/session";
import type { SessionRun } from "@/lib/eval/report";

export const runtime = "nodejs";
export const maxDuration = 300; // a first run reads a whole video; the tab runs one case per request

type Results = Record<string, { first?: CaseRun; cached?: CaseRun; session?: SessionRun }>;
const DEFAULT_PER_CASE = 0.02; // until a case has been run once: the brief's budget line per recipe
const usd = (n: number) => `$${n.toFixed(3)}`;

/** GET ?ids=a,b&mode=first → the estimated cost of running those cases (from their last run, else $0.02 each). */
export async function GET(request: Request) {
  const denied = evalGuard(request);
  if (denied) return denied;
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "cached" ? "cached" : "first";
  const ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean);
  const results = await getDoc<Results>(EVAL_RESULTS, {});
  const perCase = ids.map((id) => ({ id, usd: mode === "cached" ? 0 : results[id]?.first?.costUsd || DEFAULT_PER_CASE }));
  return Response.json({ mode, perCase, totalUsd: perCase.reduce((s, x) => s + x.usd, 0), maxUsd: evalMaxUsd() });
}

/**
 * POST { id, mode: "first" | "cached", runId, confirm: true } → runs ONE case and streams NDJSON:
 * {type:"progress"…} lines, then {type:"result", run}. A "Run all" is several calls sharing a runId; the run's
 * total spend is kept server-side and the next case is refused once it passes EVAL_MAX_USD (default $1).
 */
export async function POST(request: Request) {
  const denied = evalGuard(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as { id?: string; mode?: string; runId?: string; confirm?: boolean } | null;
  if (!body?.confirm) return Response.json({ error: "Confirm the estimated cost first." }, { status: 400 });
  const golden = (await loadGolden()).find((c) => c.id === body.id);
  if (!golden) return Response.json({ error: "Unknown case" }, { status: 404 });
  // A scripted cook session on the case's recipe (from its last run): questions, Help!, a version, Hindi view.
  const mode = body.mode === "cached" ? "cached" : "first";
  const runKey = `eval_run_${String(body.runId ?? "single").replace(/\W/g, "").slice(0, 40)}`;
  const spent = await getDoc<number>(runKey, 0);
  const max = evalMaxUsd();
  if (spent >= max) return Response.json({ error: `This run has spent ${usd(spent)}, at the ${usd(max)} limit (EVAL_MAX_USD). Start a new run to continue.` }, { status: 402 });
  if (body.mode === "session") {
    const results = await getDoc<Results>(EVAL_RESULTS, {});
    const recipe = results[golden.id]?.first?.recipe ?? results[golden.id]?.cached?.recipe;
    if (!recipe) return Response.json({ error: "Run the case first: the cook session needs its recipe." }, { status: 409 });
    const session = await runSession(recipe);
    await setDoc(runKey, spent + session.costUsd);
    await setDoc(EVAL_RESULTS, { ...results, [golden.id]: { ...results[golden.id], session } });
    return Response.json({ type: "session", session });
  }


  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (o: unknown) => ctrl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        const run = await runCase(golden, mode, max - spent, (p) => send({ type: "progress", ...p }));
        await setDoc(runKey, spent + run.costUsd + (run.judge?.costUsd ?? 0));
        const results = await getDoc<Results>(EVAL_RESULTS, {});
        await setDoc(EVAL_RESULTS, { ...results, [golden.id]: { ...results[golden.id], [mode]: run } });
        send({ type: "result", run, runSpentUsd: spent + run.costUsd + (run.judge?.costUsd ?? 0), maxUsd: max });
      } catch (e) {
        send({ type: "error", error: e instanceof Error ? e.message.slice(0, 200) : "failed" });
      }
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
