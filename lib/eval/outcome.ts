/**
 * A stored run → what the scorer needs, so old runs can be re-scored with the current rules and ground truth
 * (free: it never calls the AI; the step judgement comes from the cache). Pure.
 */
import type { GoldenCase } from "@/eval/golden/schema";
import type { CaseRun } from "./runCase";
import { scoreCase, type CaseScore, type RunOutcome, type StepJudgement } from "./score";

export function outcomeOf(run: Pick<CaseRun, "recipe" | "outcome" | "calls">): RunOutcome {
  const { recipe, outcome } = run;
  const provider = run.calls.find((x) => x.status === "provider_error");
  return {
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
}

export function scoreRun(c: GoldenCase, run: Pick<CaseRun, "recipe" | "outcome" | "calls">, judge: StepJudgement | null): CaseScore {
  if (run.outcome.kind === "skipped") return { id: c.id, status: "needs ground truth", verdict: null, verdictReason: "Pick the video first.", metrics: {}, traps: [], openQuestions: ["url"], findings: [run.outcome.message ?? ""], misses: [] };
  const score = scoreCase(c, outcomeOf(run), judge);
  const provider = run.calls.find((x) => x.status === "provider_error");
  if (run.recipe && provider) score.findings.unshift(`${provider.provider} ${provider.errorCode}: ${provider.errorMessage ?? "refused"} — scored the fallback (captions / description).`);
  if (run.outcome.kind === "budget") score.findings.unshift(run.outcome.message!);
  if (judge === null && run.recipe && c.steps.length) score.findings.push("Steps not judged by meaning (the judge didn't run): keyword score shown.");
  return score;
}
