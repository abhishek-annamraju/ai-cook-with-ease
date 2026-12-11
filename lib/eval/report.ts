/**
 * Summary numbers and the submission report (eval/results.md + results.json). Pure: used by the /test tab's
 * "Export report" and by `npm run eval`.
 */
import type { GoldenCase } from "@/eval/golden/schema";
import { openQuestions } from "./golden";
import { USAGE } from "@/config/usage";
import { MANUAL_CHECKS } from "./checklist";
import type { CaseRun } from "./runCase";
import { MISS_LABEL, missCounts, type MetricId, type MissReason } from "./score";

export type ResultsDoc = Record<string, { first?: CaseRun; cached?: CaseRun; session?: SessionRun }>;
export interface SessionRun {
  ranAt: string;
  costUsd: number;
  calls: Array<{ what: string; ms: number; costUsd: number; status: string }>;
  ttsNote: string;
}
/** The Playwright fake-microphone run on the real cook page (scripts/speech/fake-mic.cjs). */
export interface BrowserMicDoc {
  ranAt: string;
  rows: Array<{ fixture: string; noise: string; expected: string; sttCalls: number; heard: string[]; result: string; ok: boolean }>;
  noiseOnly: { seconds: number; sttCalls: number; triggers: number } | null;
}
export interface SpeechDoc {
  ranAt: string;
  /** false = rules only: the phrases handed to the AI were not asked, and count as not correct. */
  aiAsked?: boolean;
  layerA: { total: number; correct: number; falseTriggers: number; negatives: number; ruleShare: number; medianRuleMs: number | null; medianAiMs: number | null; aiCostUsd: number; rows: Array<{ text: string; lang: string; group: string; expected: string; actual: string; route: string; ok: boolean; ms: number }> };
  layerB?: { ranAt?: string; note: string; rows: Array<{ fixture: string; noise: string; heard?: string; actual?: string; route?: string; detected: boolean; intentOk: boolean; ms: number | null; costUsd: number }>; browser?: BrowserMicDoc | null } | null;
  tts?: { steps: number; ok: number; issues: string[] } | null;
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
};
const pctl = (xs: number[], p: number) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)];
};

export function summarise(results: ResultsDoc) {
  const firsts = Object.values(results).map((r) => r.first).filter((r): r is CaseRun => Boolean(r && r.outcome.kind === "recipe"));
  const cacheds = Object.values(results).map((r) => r.cached).filter((r): r is CaseRun => Boolean(r && r.outcome.kind === "recipe"));
  const sessions = Object.values(results).map((r) => r.session).filter((s): s is SessionRun => Boolean(s));
  const costs = firsts.map((r) => r.costUsd);
  const times = firsts.map((r) => r.timeMs);
  const avgCost = costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : null;
  const avgSession = sessions.length ? sessions.reduce((a, s) => a + s.costUsd, 0) / sessions.length : null;
  const perUser = avgCost == null ? null : USAGE.newRecipesPerUserPerMonth * (1 - USAGE.cacheHitRate) * avgCost + USAGE.cookSessionsPerUserPerMonth * (avgSession ?? 0);
  return {
    recipesRun: firsts.length,
    avgCostUsd: avgCost,
    maxCostUsd: costs.length ? Math.max(...costs) : null,
    avgSessionUsd: avgSession,
    medianTimeMs: median(times),
    p90TimeMs: pctl(times, 0.9),
    cachedAvgCostUsd: cacheds.length ? cacheds.reduce((a, r) => a + r.costUsd, 0) / cacheds.length : null,
    cachedMedianTimeMs: median(cacheds.map((r) => r.timeMs)),
    recipesPer20: avgCost ? Math.floor(USAGE.budgetUsd / avgCost) : null,
    costPer1000UsersUsd: perUser == null ? null : perUser * USAGE.usersPerMonth,
    usage: USAGE,
  };
}

const money = (x: number | null | undefined, d = 4) => (x == null ? "–" : `$${x.toFixed(d)}`);
const secs = (ms: number | null | undefined) => (ms == null ? "–" : `${(ms / 1000).toFixed(1)} s`);
const pct = (x: number | null | undefined) => (x == null ? "–" : `${Math.round(x * 100)}%`);
const metric = (r: CaseRun | undefined, k: MetricId) => {
  const m = r?.score.metrics[k];
  if (!m) return "–";
  if (m.pending) return "– pending ground truth";
  const mark = m.status === "pass" ? "✅" : m.status === "fail" ? "✗" : "–";
  const main = m.value != null && k !== "invented" ? `${mark} ${pct(m.value)}` : mark;
  return m.secondary ? `${main} (${m.secondary})` : main;
};

export function buildMarkdown(golden: GoldenCase[], results: ResultsDoc, speech: SpeechDoc | null, checklist: Record<string, boolean>, ranAt = new Date().toISOString()) {
  const s = summarise(results);
  const usable = golden.filter((c) => results[c.id]?.first?.score.verdict === "usable").length;
  const needsReview = golden.filter((c) => results[c.id]?.first?.score.verdict === "usable, needs review").length;
  const fixNeeded = golden.filter((c) => results[c.id]?.first?.score.verdict === "usable, fix needed").length;
  const lines: string[] = [];
  lines.push(`# Evaluation results — ${ranAt.slice(0, 10)}`, "");
  lines.push(
    `We ran the app's real production pipeline on a hand-checked golden set of ${golden.length - 1} YouTube recipe videos (easy → hard, English, Hindi and music-only) plus 1 refusal case, scored every extraction against the ground truth (ingredients, quantities, honesty, steps, Indian cues, 2× scaling, diet and allergens, known traps; steps matched by meaning, every miss classified so only real app errors count), and logged every AI call's time and cost. ` +
      `${usable}/${golden.length} cases were usable as-is, ${needsReview} usable but need a person to review some items, ${fixNeeded} are usable but need an app fix. Average AI cost per recipe: ${money(s.avgCostUsd)} (max ${money(s.maxCostUsd)}); median time to result ${secs(s.medianTimeMs)} (p90 ${secs(s.p90TimeMs)}); a cached re-run costs ${money(s.cachedAvgCostUsd)} in ${secs(s.cachedMedianTimeMs)}.`,
    "",
  );
  lines.push("## Overview", "");
  lines.push("| # | Difficulty | Video | Status | Verdict | App errors / to review | Recall | Quantities | Honesty | Steps | Timestamps | Cues | Scaling | Diet | Cost | Time | Cached |");
  lines.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const c of golden) {
    const r = results[c.id]?.first;
    const cached = results[c.id]?.cached;
    lines.push(
      `| ${c.slot} | ${c.difficulty} | [${c.title}](${c.url || c.channelUrl}) | ${r?.score.status ?? "not run"} | ${r?.score.verdictReason ?? r?.score.verdict ?? "–"} | ${r?.score.misses ? `${missCounts(r.score).app_wrong} / ${missCounts(r.score).wording_mismatch + missCounts(r.score).gt_unverified + missCounts(r.score).extra_in_video}` : "–"} | ${metric(r, "recall")} | ${metric(r, "quantities")} | ${metric(r, "honesty")} | ${metric(r, "steps")} | ${metric(r, "timestamps")} | ${metric(r, "cues")} | ${metric(r, "scaling")} | ${metric(r, "diet")} | ${money(r?.costUsd)} | ${secs(r?.timeMs)} | ${cached ? `${money(cached.costUsd)} / ${secs(cached.timeMs)}` : "–"} |`,
    );
  }
  lines.push("", "## What the app got wrong (counts against it)", "");
  lines.push("Every miss below is a real app error: wrong, missing or invented. Scorer and ground-truth issues are not here; they are under “Test-set limitations”.", "");
  for (const c of golden) {
    const r = results[c.id]?.first;
    lines.push(`### ${c.slot}. ${c.title} (${c.difficulty})`, "");
    if (!r) lines.push("- Not run yet.");
    else if (r.score.status === "provider_error") lines.push(`- Not scored: ${r.score.findings[0] ?? "provider error"}`);
    else {
      if (r.score.verdictReason) lines.push(`**${r.score.verdictReason}**`, "");
      const wrong = (r.score.misses ?? []).filter((x) => x.reason === "app_wrong");
      for (const x of wrong) lines.push(`- [${x.metric}] ${x.text}`);
      const tripped = r.score.traps.filter((t) => t.result === "tripped");
      if (tripped.length && !wrong.some((x) => x.metric === "traps")) lines.push(`- Traps tripped: ${tripped.map((t) => t.trap).join("; ")}`);
      if (!wrong.length && !tripped.length) lines.push("- No app errors found.");
    }
    lines.push("");
  }
  lines.push("## Speech", "");
  if (!speech) lines.push("Speech suite not run yet.");
  else {
    const a = speech.layerA;
    lines.push("| Metric | Result | Target |", "|---|---|---|");
    const cmds = a.rows.filter((r) => r.expected !== "none");
    lines.push(`| Intent accuracy (clean transcripts, ${cmds.length} commands${speech.aiAsked ? "" : ", rules only — AI not asked"}) | ${pct(cmds.filter((r) => r.ok).length / Math.max(1, cmds.length))} | ≥95% |`);
    lines.push(`| False triggers on ${a.negatives} non-commands (TV, chatter, nex's own words) | ${a.falseTriggers} | 0–1 |`);
    lines.push(`| Handled by free rules vs paid AI | ${pct(a.ruleShare)} rules | report |`);
    lines.push(`| Median latency, rule path / AI path | ${a.medianRuleMs ?? "–"} ms / ${a.medianAiMs ?? "–"} ms | <300 ms / <1.5 s |`);
    lines.push(`| AI cost for the phrases the rules handed over | ${money(a.aiCostUsd)} | report |`);
    if (speech.layerB) {
      const b = speech.layerB.rows;
      const by = (n: string) => b.filter((x) => x.noise === n);
      for (const n of [...new Set(b.map((x) => x.noise))]) lines.push(`| Audio, ${n} | ${by(n).filter((x) => x.intentOk).length}/${by(n).length} correct | ${n === "clean" ? "≥95%" : n.includes("10") ? "≥85%" : "report"} |`);
      lines.push("", `_Layer B: ${speech.layerB.note}_`);
    }
    if (speech.tts) lines.push("", `Read-aloud text checks: ${speech.tts.ok}/${speech.tts.steps} steps clean${speech.tts.issues.length ? ` (issues: ${speech.tts.issues.slice(0, 5).join("; ")})` : ""}.`);
  }
  const done = Object.values(checklist).filter(Boolean).length;
  lines.push("", `Manual on-device checklist: ${done}/${MANUAL_CHECKS.length} ticked.`, ...MANUAL_CHECKS.map((c) => `- [${checklist[c.id] ? "x" : " "}] ${c.text}`), "");
  lines.push("## Cost and latency", "");
  lines.push(`- Average / max AI cost per recipe (extraction): ${money(s.avgCostUsd)} / ${money(s.maxCostUsd)}`);
  lines.push(`- Average cost of a full cook session (read-aloud, 3 questions, 1 rescue, 1 version, helper in Hindi): ${money(s.avgSessionUsd)}`);
  lines.push(`- Median / p90 time to result: ${secs(s.medianTimeMs)} / ${secs(s.p90TimeMs)}`);
  lines.push(`- Cached re-run: ${money(s.cachedAvgCostUsd)} in ${secs(s.cachedMedianTimeMs)}`);
  lines.push(`- Projected: ${s.recipesPer20 ?? "–"} new recipes per $${USAGE.budgetUsd}; ${money(s.costPer1000UsersUsd, 2)} per 1,000 users a month (${USAGE.newRecipesPerUserPerMonth} imports and ${USAGE.cookSessionsPerUserPerMonth} cook sessions each, ${Math.round(USAGE.cacheHitRate * 100)}% cache hits; config/usage.ts)`);
  lines.push("", "## Test-set limitations (not counted against the app)", "");
  lines.push("These are scorer artefacts and unverified ground truth, listed so nothing is hidden. A person should check each one against the video.", "");
  const order: MissReason[] = ["wording_mismatch", "gt_unverified", "extra_in_video"];
  let anyLimit = false;
  for (const c of golden) {
    const r = results[c.id]?.first;
    const review = (r?.score.misses ?? []).filter((x) => x.reason !== "app_wrong");
    const open = openQuestions(c);
    const unjudged = r?.score.stepsJudged === false;
    if (!review.length && !open.length && !unjudged) continue;
    anyLimit = true;
    lines.push(`**${c.slot}. ${c.title}**`, "");
    for (const reason of order) for (const x of review.filter((y) => y.reason === reason)) lines.push(`- ${MISS_LABEL[reason]} [${x.metric}]: ${x.text}`);
    if (unjudged) lines.push("- Steps not judged by meaning in this run (keyword score only).");
    if (open.length) lines.push(`- Ground truth still to verify: ${open.join(", ")}`);
    lines.push("");
  }
  if (!anyLimit) lines.push("- None for the recipes run.");
  lines.push("- Most golden items come from the creator's written recipe, checked against the video when the set was made; items still in doubt are marked “verify” and are not counted.");
  lines.push("- Steps are matched by meaning (a cheap AI judge, tagged eval, cost shown per case); the keyword score is shown beside it.");
  lines.push("- Speech audio tests use synthetic voices and synthetic kitchen noise; real voices are on the manual checklist.");
  lines.push("", "## Known gaps and next steps", "");
  lines.push("- Step timestamps, some durations and upload dates are still to be filled in after watching (see “Still to verify”).");
  lines.push("- V4 is provisional: its steps are written after watching; R1's URL is picked by the PM.");
  lines.push("- Speech layer B uses generated TTS fixtures and synthetic kitchen noise; real recordings and on-phone checks are in the manual checklist.");
  return lines.join("\n") + "\n";
}
