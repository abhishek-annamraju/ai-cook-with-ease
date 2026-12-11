import "server-only";
import { runTagged, type SinkRow } from "@/lib/telemetry/aiLog";
import { getAISettings } from "@/lib/server/settings";
import { resolveTask } from "@/lib/ai/provider";
import { AUDIO_PRICES_PER_MIN } from "@/config/pricing";
import { POST as nex } from "@/app/api/nex/route";
import { POST as rescue } from "@/app/api/rescue/route";
import { POST as modify } from "@/app/api/modify/route";
import { POST as translate } from "@/app/api/translate/route";
import type { Recipe } from "@/lib/types";
import type { SessionRun } from "./report";

const call = (handler: (r: Request) => Promise<Response>, body: Record<string, unknown>) =>
  handler(new Request("http://eval.local/api", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "eval" }, body: JSON.stringify(body) }));

/**
 * A scripted cook session on one recipe, through the app's real routes (in-process, tagged "eval"):
 * read every step aloud, ask nex 3 questions, 1 Help!, 1 version (less oil), the cook-for-my-cook view in Hindi.
 * Read-aloud is free with the browser voice; with the OpenAI voice it's priced from the characters (not called).
 */
export async function runSession(recipe: Recipe): Promise<SessionRun> {
  const sink: SinkRow[] = [];
  const rows: SessionRun["calls"] = [];
  const base = { recipeId: recipe.id, recipe };
  const step = async (what: string, fn: () => Promise<Response>) => {
    const before = sink.length;
    const t = Date.now();
    let status = "ok";
    try {
      const res = await fn();
      await res.text(); // drain streams (versions stream their progress)
      if (!res.ok) status = `http ${res.status}`;
    } catch (e) {
      status = e instanceof Error ? e.message.slice(0, 60) : "error";
    }
    const cost = sink.slice(before).reduce((s, r) => s + Number(r.costUsd || 0), 0);
    rows.push({ what, ms: Date.now() - t, costUsd: cost, status });
  };

  await runTagged(
    "eval",
    async () => {
      const mid = Math.min(1, recipe.steps.length - 1);
      for (const q of ["How much salt do I add?", "Can I use oil instead of ghee?", "How do I know this step is done?"])
        await step(`nex: “${q}”`, () => call(nex, { ...base, stepIdx: mid, channel: "voice", messages: [{ role: "user", content: q }] }));
      await step("Help!: too salty", () => call(rescue, { ...base, problem: "too_salty", stepIdx: mid }));
      await step("Version: less oil", () => call(modify, { ...base, modifiers: ["less_oil"] }));
      await step("Cook for my cook: Hindi", () => call(translate, { ...base, to: "hi" }));
    },
    `eval-session:${recipe.id}`,
    sink,
  );

  // Read-aloud: every step, with the voice the admin chose.
  const speaking = resolveTask("speaking", await getAISettings());
  const chars = recipe.steps.reduce((s, x) => s + (x.eli5Text || x.text).length, 0);
  const minutes = chars / 5 / 150; // ~5 characters a word, ~150 words a minute
  const ttsUsd = speaking?.provider === "openai" && speaking.model ? minutes * (AUDIO_PRICES_PER_MIN[speaking.model] ?? 0.015) : 0;
  rows.unshift({ what: `Read aloud: ${recipe.steps.length} steps (${chars} characters)`, ms: 0, costUsd: ttsUsd, status: speaking?.provider === "openai" ? "estimated" : "browser voice" });

  return {
    ranAt: new Date().toISOString(),
    costUsd: rows.reduce((s, r) => s + r.costUsd, 0),
    calls: rows,
    ttsNote: speaking?.provider === "openai" ? `OpenAI voice: priced from ${chars} characters (≈${minutes.toFixed(1)} min), not called.` : "Browser voice: free.",
  };
}
