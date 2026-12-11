import "server-only";
import { extractRecipe } from "@/lib/extract/pipeline";
import { runTagged, type SinkRow } from "@/lib/telemetry/aiLog";
import type { GoldenCase } from "@/eval/golden/schema";
import type { Recipe, StreamEvent } from "@/lib/types";
import { scoreCase, type CaseScore, type RunOutcome } from "./score";

/** One AI call as the report shows it (counts, timings, model: never prompts or keys). */
export interface CallRow {
  label: string;
  purpose: string;
  provider: string;
  model: string;
  ms: number;
  costUsd: number;
  priceKnown: boolean;
  status: string;
  errorCode: string | null;
  errorMessage: string | null;
  attempt: number;
  tokensIn: number;
  tokensOut: number;
}
export interface StageRow {
  stage: string;
  message: string;
  atMs: number; // since submit
  ms: number; // until the next stage (or the end)
}
export interface CaseRun {
  id: string;
  mode: "first" | "cached";
  ranAt: string;
  timeMs: number; // submit → card ready (or error)
  firstProgressMs: number | null;
  cached: boolean;
  costUsd: number; // AI $ for this recipe (evaluation calls only, never mixed into production cost)
  costUnknown: boolean; // some call had no price
  escalated: boolean;
  calls: CallRow[];
  stages: StageRow[];
  outcome: { kind: "recipe" | "refused" | "error" | "skipped" | "budget"; code?: string | null; message?: string | null };
  recipe: Recipe | null;
  score: CaseScore;
}

const toRow = (r: SinkRow): CallRow => ({
  label: String(r.label),
  purpose: String(r.purpose ?? ""),
  provider: String(r.provider ?? ""),
  model: String(r.model ?? ""),
  ms: Number(r.ms ?? 0),
  costUsd: Number(r.costUsd ?? 0),
  priceKnown: r.priceKnown !== false,
  status: String(r.status ?? "ok"),
  errorCode: (r.errorCode as string) ?? null,
  errorMessage: typeof r.errorMessage === "string" ? r.errorMessage.replace(/(key|token)=\S+/gi, "$1=[hidden]").slice(0, 200) : null,
  attempt: Number(r.attempt ?? 1),
  tokensIn: Number(r.tokensIn ?? 0),
  tokensOut: Number(r.tokensOut ?? 0),
});

/**
 * Runs one golden case through the REAL production pipeline (no mocks), tagged "eval". `mode: "cached"` lets the
 * cache answer (should be $0 and fast); "first" reads the video again with the same models. Stops early if the
 * run's AI spend passes `budgetUsd`. `onProgress` streams nex's progress lines to the /test tab.
 */
export async function runCase(c: GoldenCase, mode: "first" | "cached", budgetUsd: number, onProgress: (p: { stage: string; message: string; atMs: number }) => void): Promise<CaseRun> {
  const t0 = Date.now();
  const sink: SinkRow[] = [];
  const marks: Array<{ stage: string; message: string; atMs: number }> = [];
  let recipe: Recipe | null = null;
  let cached = false;
  let outcome: CaseRun["outcome"] = { kind: "error", code: "no_response" };

  if (!c.url) {
    outcome = { kind: "skipped", code: "needs ground truth", message: "No URL yet: pick it in the ground-truth editor." };
  } else {
    await runTagged(
      "eval",
      async () => {
        for await (const ev of extractRecipe({ kind: "url", url: c.url, noCache: mode === "first" }) as AsyncGenerator<StreamEvent>) {
          const atMs = Date.now() - t0;
          if (ev.type === "progress") {
            marks.push({ stage: ev.stage, message: ev.message, atMs });
            onProgress({ stage: ev.stage, message: ev.message, atMs });
          } else if (ev.type === "done") {
            recipe = ev.recipe;
            cached = ev.cached;
            outcome = { kind: "recipe" };
          } else if (ev.type === "error") {
            outcome = { kind: ev.code === "not_cooking" || ev.code === "unsafe" ? "refused" : "error", code: ev.code, message: `${ev.message}${ev.hint ? ` ${ev.hint}` : ""}` };
          }
          if (sink.reduce((s, r) => s + Number(r.costUsd || 0), 0) > budgetUsd) {
            outcome = { kind: "budget", code: "budget", message: `Stopped: this run passed the $${budgetUsd.toFixed(2)} budget (EVAL_MAX_USD).` };
            break;
          }
        }
      },
      `eval:${c.id}:${t0}`,
      sink,
    );
  }

  const end = Date.now() - t0;
  const calls = sink.map(toRow);
  const stages: StageRow[] = marks.map((mk, i) => ({ ...mk, ms: (marks[i + 1]?.atMs ?? end) - mk.atMs }));
  const provider = calls.find((x) => x.status === "provider_error");
  const run: RunOutcome = {
    recipe,
    refused: outcome.kind === "refused",
    errorCode: outcome.code ?? null,
    // A provider refusal (billing, quota) that left no recipe is a result in itself, shown in red.
    providerError:
      !recipe && provider
        ? { code: provider.errorCode ?? "provider", message: provider.errorMessage ?? `${provider.provider} refused the call` }
        : // An outside block, not an app mistake: YouTube unreachable from the server, or no AI configured.
          !recipe && ((outcome.code === "no_attribution" && /reach YouTube/i.test(outcome.message ?? "")) || outcome.code === "ai_down")
          ? { code: outcome.code === "ai_down" ? "ai_down" : "youtube_unreachable", message: outcome.message ?? "" }
          : null,
  };
  const score: CaseScore =
    outcome.kind === "skipped"
      ? { id: c.id, status: "needs ground truth", verdict: null, metrics: {}, traps: [], openQuestions: ["url"], findings: [outcome.message ?? ""] }
      : scoreCase(c, run);
  if (recipe && provider) score.findings.unshift(`${provider.provider} ${provider.errorCode}: ${provider.errorMessage ?? "refused"} — scored the fallback (captions / description).`);
  if (outcome.kind === "budget") score.findings.unshift(outcome.message!);

  return {
    id: c.id,
    mode,
    ranAt: new Date(t0).toISOString(),
    timeMs: end,
    firstProgressMs: marks[0]?.atMs ?? null,
    cached,
    costUsd: calls.reduce((s, x) => s + x.costUsd, 0),
    costUnknown: calls.some((x) => !x.priceKnown),
    escalated: calls.some((x) => x.attempt > 1),
    calls,
    stages,
    outcome,
    recipe,
    score,
  };
}
