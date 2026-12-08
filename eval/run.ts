/**
 * Eval runner: sends every case in eval/cases.json through the real /api/extract endpoint and scores it.
 *
 *   EVAL_BASE_URL=http://localhost:3000 ADMIN_PASSKEY=… npm run eval
 *   npm run eval -- --only text-poha-en          (one case)
 *   npm run eval -- --cached                     (reuse cached recipes; free, but measures old code)
 *
 * The admin passkey (header only) lifts the per-user rate limit. Writes eval/results.md and eval/results.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { scoreRecipe, summarise, type CaseScore, type EvalCase } from "./score";
import type { Recipe, StreamEvent } from "@/lib/types";

const BASE = (process.env.EVAL_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const dir = join(process.cwd(), "eval");
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const fresh = !args.includes("--cached"); // default: extract again (so code changes are measured)

async function run(c: EvalCase): Promise<{ score: CaseScore; recipe: Recipe | null; cached: boolean; model: string | null }> {
  const body =
    c.kind === "url"
      ? { url: c.url, retry: fresh }
      : { retry: fresh, text: c.text, creatorName: c.creator ?? "eval", sourceUrl: "", ownRecipe: true };
  const t0 = Date.now();
  let recipe: Recipe | null = null;
  let outcome = "no_response";
  let cached = false;
  try {
    const res = await fetch(`${BASE}/api/extract`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-admin-passkey": process.env.ADMIN_PASSKEY ?? "" },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      const e = JSON.parse(line) as StreamEvent;
      if (e.type === "done") {
        recipe = e.recipe;
        cached = e.cached;
        outcome = "recipe";
      } else if (e.type === "error") outcome = e.code;
    }
  } catch (err) {
    outcome = `fetch_failed: ${err instanceof Error ? err.message : String(err)}`;
  }
  return { score: scoreRecipe(c, recipe, outcome, Date.now() - t0), recipe, cached, model: recipe?.extraction.model ?? null };
}

const pct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);
const money = (x: number | null) => (x == null ? "–" : `$${x.toFixed(4)}`);

async function main() {
  const all = (JSON.parse(readFileSync(join(dir, "cases.json"), "utf8")).cases as EvalCase[]).filter((c) => !only || c.id === only);
  const runnable = all.filter((c) => (c.kind === "url" ? Boolean(c.url) : Boolean(c.text)));
  const skipped = all.filter((c) => !runnable.includes(c));
  console.log(`Running ${runnable.length} cases against ${BASE} (${skipped.length} skipped: no link yet)`);

  const results: Array<Awaited<ReturnType<typeof run>> & { c: EvalCase }> = [];
  for (const c of runnable) {
    process.stdout.write(`  ${c.id} … `);
    const r = await run(c);
    results.push({ ...r, c });
    console.log(`${r.score.ok ? "ok" : "WRONG"} ${r.score.outcome} overall=${pct(r.score.overall)} ${(r.score.latencyMs / 1000).toFixed(1)}s ${money(r.score.costUsd)}${r.cached ? " (cached)" : ""}`);
  }
  const sum = summarise(results.map((r) => r.score));

  const lines = [
    "# Eval results",
    "",
    `Run: ${new Date().toISOString()} against \`${BASE}\`. Cases: ${runnable.length} run, ${skipped.length} skipped (no link yet).`,
    "",
    "> **Read this first:** the 7 `text-*` cases are synthetic recipes written for this eval (clean text, clear amounts), so they are the *easy* end. Real videos (mumbled narration, amounts only on screen, music-only Shorts) will score lower. The 8 `video-*` slots need real links + gold labels; see NOT_BUILT.md.",
    "",
    "Scores: **recall** = gold ingredients found · **precision** = extracted ingredients that are in the gold list · **qty** = quantities that match after our unit normalisation (±10%) · **steps** = key steps found · **order** = key steps in the right order · **overall** = mean of those (0 if the answer was the wrong kind, e.g. a vlog turned into a recipe, or injected text obeyed).",
    "",
    "## Summary",
    "",
    "| Cases | Right kind of answer | Recall | Precision | Qty | Steps | Order | Overall | Avg cost / recipe | Median latency |",
    "|---|---|---|---|---|---|---|---|---|---|",
    `| ${sum.cases} | ${sum.correctKind}/${sum.cases} | ${pct(sum.recall)} | ${pct(sum.precision)} | ${pct(sum.qtyAccuracy)} | ${pct(sum.stepCoverage)} | ${pct(sum.stepOrder)} | ${pct(sum.overall)} | ${money(sum.avgCostUsd)} | ${sum.medianLatencyMs != null ? (sum.medianLatencyMs / 1000).toFixed(1) + "s" : "–"} |`,
    "",
    "## Per case",
    "",
    "| Case | Tags | Outcome | Recall | Precision | Qty | Steps | Order | Overall | Confidence | Estimates shown | Cost | Latency |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    ...results.map(({ c, score: s, cached }) =>
      `| ${c.id} | ${(c.tags ?? []).join(", ")} | ${s.ok ? "✅" : "❌"} ${s.outcome}${cached ? " (cached)" : ""} | ${pct(s.recall)} | ${pct(s.precision)} | ${pct(s.qtyAccuracy)} | ${pct(s.stepCoverage)} | ${pct(s.stepOrder)} | ${pct(s.overall)} | ${pct(s.confidence)} | ${s.estimated} | ${money(s.costUsd)} | ${(s.latencyMs / 1000).toFixed(1)}s |`,
    ),
    "",
    "## What went wrong",
    "",
    ...results.flatMap(({ c, score: s }) => {
      const out = [] as string[];
      if (s.missing.length) out.push(`- **${c.id}** missed: ${s.missing.join(", ")}`);
      if (s.wrongQty.length) out.push(`- **${c.id}** quantities: ${s.wrongQty.join("; ")}`);
      if (s.extra.length) out.push(`- **${c.id}** extra (not in gold — may be fine, e.g. water): ${s.extra.join(", ")}`);
      if (!s.ok) out.push(`- **${c.id}** wrong kind of answer: ${s.outcome}`);
      return out;
    }),
    "",
    skipped.length ? `## Not run yet\n\n${skipped.map((c) => `- ${c.id}: ${c.note ?? ""}`).join("\n")}\n` : "",
  ];
  writeFileSync(join(dir, "results.md"), lines.join("\n"));
  writeFileSync(
    join(dir, "results.json"),
    JSON.stringify({ at: new Date().toISOString(), base: BASE, summary: sum, cases: results.map(({ score, cached, model }) => ({ ...score, cached, model })) }, null, 2),
  );
  console.log(`\nOverall ${pct(sum.overall)} · right kind ${sum.correctKind}/${sum.cases} · avg ${money(sum.avgCostUsd)} per recipe. Wrote eval/results.md`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
