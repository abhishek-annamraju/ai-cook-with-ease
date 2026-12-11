/**
 * npm run eval: the /test tab's "Start testing" from the command line, against a running app (usually the
 * deployment: this sandbox-free path is where YouTube and the AI providers are reachable). Writes
 * eval/results.md and eval/results.json.
 *
 *   EVAL_BASE=https://your-app.vercel.app ADMIN_PASSKEY=… npm run eval          # shows the estimate only
 *   EVAL_BASE=… ADMIN_PASSKEY=… npm run eval -- --yes                           # runs it
 *
 * The passkey is read from the environment, sent only as a header, never printed or written to the results.
 */
import { writeFileSync } from "node:fs";
import { buildMarkdown, summarise, type ResultsDoc, type SpeechDoc } from "@/lib/eval/report";
import { ttsChecks } from "@/lib/eval/ttsCheck";
import type { GoldenCase } from "@/eval/golden/schema";

const BASE = (process.env.EVAL_BASE || "http://localhost:3000").replace(/\/$/, "");
const KEY = process.env.ADMIN_PASSKEY || process.env.EVAL_PASSKEY || "";
const yes = process.argv.includes("--yes");
const H = { "x-admin-passkey": KEY, "content-type": "application/json" };

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${BASE}${path}`, { ...init, headers: H });
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(`${path}: ${j.error ?? r.status}`);
  return j;
}

/** One case: the run streams NDJSON progress, then the result. */
async function runCase(id: string, mode: "first" | "cached", runId: string): Promise<string | null> {
  const r = await fetch(`${BASE}/api/eval/run`, { method: "POST", headers: H, body: JSON.stringify({ id, mode, runId, confirm: true }) });
  if (!r.ok || !r.body) {
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    console.log(`  ✗ ${id} ${mode}: ${j.error ?? r.status}`);
    if (r.status === 402) throw new Error("Budget reached (EVAL_MAX_USD).");
    return null;
  }
  let outcome: string | null = null;
  for (const line of (await r.text()).split("\n").filter(Boolean)) {
    const ev = JSON.parse(line) as { type: string; run?: { outcome: { kind: string }; score: { status: string }; costUsd: number; timeMs: number }; error?: string };
    if (ev.type === "result" && ev.run) {
      outcome = ev.run.outcome.kind;
      console.log(`  ${id.padEnd(4)} ${mode.padEnd(6)} ${ev.run.score.status.padEnd(18)} $${ev.run.costUsd.toFixed(4)}  ${(ev.run.timeMs / 1000).toFixed(1)} s`);
    }
    if (ev.type === "error") console.log(`  ✗ ${id}: ${ev.error}`);
  }
  return outcome;
}

async function main() {
  if (!KEY) throw new Error("Set ADMIN_PASSKEY (or EVAL_PASSKEY) in the environment.");
  const data = await json<{ golden: GoldenCase[] }>("/api/eval/results");
  const ids = data.golden.map((c) => c.id);
  const est = await json<{ totalUsd: number; maxUsd: number }>(`/api/eval/run?ids=${ids.join(",")}&mode=first`);
  const sp = await json<{ totalUsd: number }>("/api/eval/speech");
  console.log(`${ids.length} cases + cached re-run + a cook session + voice phrases on ${BASE}: about $${(est.totalUsd + sp.totalUsd + 0.01).toFixed(3)} (stops at $${est.maxUsd.toFixed(2)}).`);
  if (!yes) return console.log("Nothing run. Add --yes (npm run eval -- --yes) to run it.");

  const runId = `cli${Date.now()}`;
  console.log("1/4 first runs");
  const recipes: string[] = [];
  for (const id of ids) if ((await runCase(id, "first", runId)) === "recipe") recipes.push(id);
  if (recipes.length) {
    console.log("2/4 cached re-runs");
    for (const id of recipes) await runCase(id, "cached", runId);
    console.log("3/4 cook session");
    await json(`/api/eval/run`, { method: "POST", body: JSON.stringify({ id: recipes[0], mode: "session", confirm: true, runId }) }).catch((e) => console.log(`  ✗ ${e.message}`));
  }
  console.log("4/4 voice phrases");
  await json(`/api/eval/speech`, { method: "POST", body: JSON.stringify({ layer: "A", withAi: true, confirm: true, runId }) }).catch((e) => console.log(`  ✗ ${e.message}`));

  const out = await json<{ golden: GoldenCase[]; results: ResultsDoc; speech: SpeechDoc | null; checklist: Record<string, boolean> }>("/api/eval/results");
  const speech = out.speech ? { ...out.speech, tts: ttsChecks(out.golden, out.results) } : null;
  writeFileSync("eval/results.md", buildMarkdown(out.golden, out.results, speech, out.checklist));
  writeFileSync("eval/results.json", JSON.stringify({ exportedAt: new Date().toISOString(), base: BASE, summary: summarise(out.results), golden: out.golden, results: out.results, speech, checklist: out.checklist }, null, 2) + "\n");
  console.log("Wrote eval/results.md and eval/results.json");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
