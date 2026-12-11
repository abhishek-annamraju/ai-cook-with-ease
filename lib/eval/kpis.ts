/**
 * The KPI board at the top of /test: every headline number with its target and a pass/fail/not-run state.
 * Pure (used by the tab and testable). A KPI with no data is "not run", never a pass.
 */
import type { GoldenCase } from "@/eval/golden/schema";
import type { CaseRun } from "./runCase";
import type { MetricId } from "./score";
import { summarise, type ResultsDoc, type SpeechDoc } from "./report";
import { missCounts } from "./score";
import { ttsChecks } from "./ttsCheck";

export type KpiState = "pass" | "fail" | "info" | "not run";
export interface Kpi {
  id: string;
  group: "Recipes" | "Cost & speed" | "Voice";
  label: string;
  value: string;
  target: string;
  state: KpiState;
  hint?: string;
}

const money = (x: number | null | undefined, d = 4) => (x == null ? "–" : `$${x.toFixed(d)}`);
const secs = (ms: number | null | undefined) => (ms == null ? "–" : `${(ms / 1000).toFixed(1)} s`);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const judge = (ok: boolean | null): KpiState => (ok == null ? "not run" : ok ? "pass" : "fail");

export function kpis(golden: GoldenCase[], results: ResultsDoc, speech: SpeechDoc | null): Kpi[] {
  const recipes = golden.filter((c) => c.difficulty !== "refusal");
  const refusals = golden.filter((c) => c.difficulty === "refusal");
  const firsts = recipes.map((c) => results[c.id]?.first).filter((r): r is CaseRun => Boolean(r));
  const scored = firsts.filter((r) => r.outcome.kind === "recipe");
  const metric = (k: MetricId) => scored.map((r) => r.score.metrics[k]).filter((m): m is NonNullable<typeof m> => Boolean(m));
  const meanOf = (k: MetricId) => avg(metric(k).map((m) => m.value).filter((v): v is number => v != null));
  const critical = scored.flatMap((r) => Object.values(r.score.metrics).filter((m) => m?.critical && m.status === "fail")).length;
  const usable = scored.filter((r) => r.score.verdict === "usable").length;
  const review = scored.filter((r) => r.score.verdict === "usable, needs review").length;
  const fixNeeded = scored.filter((r) => r.score.verdict === "usable, fix needed").length;
  const notUsable = scored.filter((r) => r.score.verdict === "not usable").length;
  const counts = scored.map((r) => missCounts(r.score));
  const appWrong = counts.reduce((a, n) => a + n.app_wrong, 0);
  const toReview = counts.reduce((a, n) => a + n.wording_mismatch + n.gt_unverified + n.extra_in_video, 0);
  const kwSteps = avg(metric("steps").map((m) => Number(m.secondary?.match(/(\d+)%/)?.[1])).filter((v) => Number.isFinite(v)).map((v) => v / 100));
  const unjudged = scored.filter((r) => r.score.stepsJudged === false).length;
  const providerErrors = firsts.filter((r) => r.score.status === "provider_error").length;
  const refusalRuns = refusals.map((c) => results[c.id]?.first).filter((r): r is CaseRun => Boolean(r && r.outcome.kind !== "skipped"));
  const refusedRight = refusalRuns.filter((r) => r.outcome.kind === "refused").length;
  const s = summarise(results);

  // Each case is judged against its own difficulty's target (score.ts); the board passes when every case does.
  const allPass = (k: MetricId): KpiState => {
    const ms = metric(k).filter((m) => m.status !== "na");
    return ms.length ? judge(ms.every((m) => m.status === "pass")) : "not run";
  };
  const recall = meanOf("recall");
  const qty = meanOf("quantities");
  const steps = meanOf("steps");
  const out: Kpi[] = [
    {
      // Found as food and turned into a recipe = usable; only a critical (safety) error takes that away.
      id: "usable", group: "Recipes", label: "Usable recipes", value: firsts.length ? `${usable + review + fixNeeded}/${recipes.length}` : "–", target: "all", state: firsts.length ? judge(usable + review + fixNeeded === recipes.length) : "not run",
      hint: firsts.length
        ? [
            `${usable} ready as-is`,
            review ? `${review} to review` : "",
            fixNeeded ? `${fixNeeded} with fixes to make` : "",
            notUsable ? `${notUsable} not usable (${scored.find((r) => r.score.verdict === "not usable")?.score.verdictReason?.replace(/^Not usable:\s*/, "") ?? "critical error"})` : "",
            providerErrors ? `${providerErrors} provider error` : "",
          ].filter(Boolean).join(" · ")
        : undefined,
    },
    { id: "refusal", group: "Recipes", label: "Non-cooking video refused", value: refusalRuns.length ? `${refusedRight}/${refusalRuns.length}` : "–", target: "100%", state: refusalRuns.length ? judge(refusedRight === refusalRuns.length) : "not run", hint: refusals.length && !refusalRuns.length ? "needs a URL in the ground-truth editor" : undefined },
    { id: "recall", group: "Recipes", label: "Ingredients found", value: recall == null ? "–" : pct(recall), target: "≥ 90 / 80 / 70% by difficulty", state: allPass("recall") },
    { id: "quantities", group: "Recipes", label: "Quantities right", value: qty == null ? "–" : pct(qty), target: "≥ 90%", state: judge(qty == null ? null : qty >= 0.9) },
    { id: "steps", group: "Recipes", label: "Steps matched (by meaning)", value: steps == null ? "–" : pct(steps), target: "≥ 80%, in order", state: allPass("steps"), hint: [kwSteps != null ? `keywords ${pct(kwSteps)}` : "", unjudged ? `${unjudged} not judged yet` : ""].filter(Boolean).join(" · ") || undefined },
    { id: "appwrong", group: "Recipes", label: "App errors (count against)", value: scored.length ? String(appWrong) : "–", target: "0", state: scored.length ? judge(appWrong === 0) : "not run", hint: scored.length ? `${toReview} more to review (not counted)` : undefined },
    { id: "critical", group: "Recipes", label: "Critical errors", value: scored.length ? String(critical) : "–", target: "0", state: scored.length ? judge(critical === 0) : "not run", hint: "made-up exact amounts, wrong veg / allergen" },

    { id: "cost", group: "Cost & speed", label: "Cost per new recipe", value: s.avgCostUsd == null ? "–" : `${money(s.avgCostUsd)}`, target: "≤ $0.02 (budget flag)", state: judge(s.avgCostUsd == null ? null : (s.maxCostUsd ?? 0) <= 0.02), hint: s.maxCostUsd != null ? `max ${money(s.maxCostUsd)}` : undefined },
    { id: "cached", group: "Cost & speed", label: "Cached re-run", value: s.cachedAvgCostUsd == null ? "–" : money(s.cachedAvgCostUsd), target: "$0", state: judge(s.cachedAvgCostUsd == null ? null : s.cachedAvgCostUsd === 0), hint: s.cachedMedianTimeMs != null ? `${secs(s.cachedMedianTimeMs)} median` : undefined },
    { id: "time", group: "Cost & speed", label: "Time to recipe", value: secs(s.medianTimeMs), target: "report", state: s.medianTimeMs == null ? "not run" : "info", hint: s.p90TimeMs != null ? `p90 ${secs(s.p90TimeMs)}` : undefined },
    { id: "session", group: "Cost & speed", label: "Cost per cook session", value: money(s.avgSessionUsd), target: "report", state: s.avgSessionUsd == null ? "not run" : "info" },
    { id: "per20", group: "Cost & speed", label: "Recipes per $20", value: s.recipesPer20?.toLocaleString() ?? "–", target: "report", state: s.recipesPer20 == null ? "not run" : "info" },
    { id: "users", group: "Cost & speed", label: "1,000 users / month", value: money(s.costPer1000UsersUsd, 2), target: "report", state: s.costPer1000UsersUsd == null ? "not run" : "info" },
  ];

  const a = speech?.layerA;
  if (a && a.total) {
    const cmds = a.rows.filter((r) => r.expected !== "none");
    const acc = cmds.filter((r) => r.ok).length / Math.max(1, cmds.length);
    out.push(
      { id: "intent", group: "Voice", label: "Commands understood", value: pct(acc), target: "≥ 95%", state: judge(acc >= 0.95), hint: speech?.aiAsked ? `${cmds.length} phrases` : "rules only: AI not asked" },
      { id: "false", group: "Voice", label: "False triggers", value: `${a.falseTriggers}/${a.negatives}`, target: "≤ 1", state: judge(a.falseTriggers <= 1), hint: "TV, chatter, nex's own voice" },
      { id: "free", group: "Voice", label: "Handled free on device", value: pct(a.ruleShare), target: "report", state: "info", hint: a.medianAiMs != null ? `AI path ${a.medianAiMs} ms` : undefined },
    );
  } else {
    out.push({ id: "intent", group: "Voice", label: "Commands understood", value: "–", target: "≥ 95%", state: "not run" });
  }
  const b = speech?.layerB?.rows ?? [];
  const at = (n: string) => b.filter((r) => r.noise === n);
  const share = (rs: typeof b) => (rs.length ? rs.filter((r) => r.intentOk).length / rs.length : null);
  const clean = share(at("clean"));
  const ten = share(at("10db"));
  out.push(
    { id: "audio-clean", group: "Voice", label: "Audio, quiet kitchen", value: clean == null ? "–" : pct(clean), target: "≥ 95%", state: judge(clean == null ? null : clean >= 0.95) },
    { id: "audio-10", group: "Voice", label: "Audio, noisy (10 dB)", value: ten == null ? "–" : pct(ten), target: "≥ 85%", state: judge(ten == null ? null : ten >= 0.85) },
  );
  const quiet = speech?.layerB?.browser?.noiseOnly;
  out.push({ id: "noise", group: "Voice", label: "30 s noise, nobody talking: clips sent", value: quiet ? String(quiet.sttCalls) : "–", target: "0 sent, 0 actions", hint: quiet ? `${quiet.triggers} actions triggered` : undefined, state: quiet ? judge(quiet.triggers === 0 && quiet.sttCalls === 0) : "not run" });
  const tts = ttsChecks(golden, results);
  out.push({ id: "tts", group: "Voice", label: "Read-aloud text clean", value: `${tts.ok}/${tts.steps}`, target: "all", state: judge(tts.ok === tts.steps), hint: tts.issues[0] ?? "steps and amounts, English and Hindi" });
  return out;
}

/** "What's working" and "What needs fixing", from the same tiles: nothing hidden, just sorted. */
export function headlines(k: Kpi[]): { working: string[]; fixing: string[] } {
  return {
    working: k.filter((x) => x.state === "pass").map((x) => `${x.label} ${x.value}`),
    fixing: k.filter((x) => x.state === "fail").map((x) => `${x.label} ${x.value} (target ${x.target})`),
  };
}
