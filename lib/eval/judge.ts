import "server-only";
import { createHash } from "node:crypto";
import { withTask } from "@/lib/ai/provider";
import { CostTracker } from "@/lib/ai/cost";
import { runTagged, type SinkRow } from "@/lib/telemetry/aiLog";
import { getDoc, setDoc } from "@/lib/server/evalStore";
import type { GoldenCase } from "@/eval/golden/schema";
import type { Recipe } from "@/lib/types";
import type { StepJudgement } from "./score";

export const JUDGE_VERSION = "judge.steps.v1";

const SYSTEM = `You compare a recipe app's steps with a hand-checked reference ("golden") for the same cooking video.
For EACH golden step, list the app steps that do the same thing, by meaning, not wording. One app step may cover
several golden steps (merged), and one golden step may be spread over several app steps (split). Hindi and English
names are the same ingredient (jeera = cumin, rai/sarson = mustard seeds, kadi patta = curry leaves, haldi = turmeric,
hing = asafoetida, hara dhaniya = coriander leaves, suji = rava = semolina, poha = flattened rice, tamatar = tomato,
pyaaz = onion, lahsun = garlic, adrak = ginger, hari mirch = green chilli, lal mirch = red chilli).
A golden step is covered only if the app tells the cook to do that action (same ingredient, same action); a
different amount or time still counts as covered (amounts are checked elsewhere). If nothing does it, give [].
Then, for each doneness cue, say whether the app's steps tell the cook that cue (same meaning).
Answer only with the JSON asked for.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["steps", "cues"],
  properties: {
    steps: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["golden", "app"], properties: { golden: { type: "integer" }, app: { type: "array", items: { type: "integer" } } } },
    },
    cues: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["cue", "found"], properties: { cue: { type: "integer" }, found: { type: "boolean" } } },
    },
  },
} as const;

/**
 * "Same step?" by meaning, for the scorer. One cheap call per case, tagged "eval" and logged with its cost.
 * Cached by content (golden steps + app steps + cues), so a re-run of the same recipe costs nothing.
 * Returns null if the judge can't run (no AI, error): the scorer then marks steps "not judged" instead of guessing.
 */
export async function judgeSteps(c: GoldenCase, recipe: Recipe): Promise<StepJudgement | null> {
  const cues = c.indianCues.doneness ?? [];
  if (!c.steps.length && !cues.length) return null;
  const appSteps = recipe.steps.map((s) => s.text);
  const key = createHash("sha1").update(JSON.stringify([JUDGE_VERSION, c.steps.map((s) => s.text), appSteps, cues])).digest("hex").slice(0, 24);
  const cached = await getDoc<StepJudgement | null>(`eval_judge_${key}`, null);
  if (cached) return { ...cached, cached: true, costUsd: 0 };

  const sink: SinkRow[] = [];
  const text = [
    `Golden steps:\n${c.steps.map((s, i) => `${i + 1}. ${s.text}`).join("\n")}`,
    `App steps:\n${appSteps.map((t, i) => `${i + 1}. ${t}`).join("\n")}`,
    cues.length ? `Doneness cues:\n${cues.map((x, i) => `${i + 1}. ${x}`).join("\n")}` : "Doneness cues: none",
  ].join("\n\n");
  try {
    const out = await runTagged(
      "eval",
      () =>
        withTask("gate", (p, model) =>
          p.generateStructured<{ steps: Array<{ golden: number; app: number[] }>; cues: Array<{ cue: number; found: boolean }> }>({
            label: JUDGE_VERSION,
            system: SYSTEM,
            tier: "cheap",
            model,
            maxTokens: 1500,
            schema: SCHEMA as unknown as Record<string, unknown>,
            schemaName: "step_judge",
            parts: [{ type: "text", text }],
            tracker: new CostTracker("eval", c.id),
          }),
        ),
      `eval-judge:${c.id}`,
      sink,
    );
    // Back to 0-based indexes, dropping anything out of range.
    const judgement: StepJudgement = {
      matches: c.steps.map((_, gi) => ({
        golden: gi,
        app: [...new Set((out.steps.find((s) => s.golden === gi + 1)?.app ?? []).map((a) => a - 1).filter((a) => a >= 0 && a < appSteps.length))],
      })),
      cuesFound: cues.map((_, ci) => Boolean(out.cues.find((x) => x.cue === ci + 1)?.found)),
      model: String(sink[0]?.model ?? ""),
      costUsd: sink.reduce((s, r) => s + Number(r.costUsd || 0), 0),
      cached: false,
    };
    await setDoc(`eval_judge_${key}`, { ...judgement, costUsd: 0 });
    return judgement;
  } catch {
    return null;
  }
}

/** Only the cached judgement (never calls the AI): used when re-scoring stored runs on page load. */
export async function cachedJudgement(c: GoldenCase, recipe: Recipe): Promise<StepJudgement | null> {
  const cues = c.indianCues.doneness ?? [];
  const key = createHash("sha1").update(JSON.stringify([JUDGE_VERSION, c.steps.map((s) => s.text), recipe.steps.map((s) => s.text), cues])).digest("hex").slice(0, 24);
  const j = await getDoc<StepJudgement | null>(`eval_judge_${key}`, null);
  return j ? { ...j, cached: true, costUsd: 0 } : null;
}
