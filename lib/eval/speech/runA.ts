import "server-only";
import { runTagged, type SinkRow } from "@/lib/telemetry/aiLog";
import { POST as intent } from "@/app/api/intent/route";
import type { SpeechDoc } from "@/lib/eval/report";
import { UTTERANCES } from "./utterances";
import { routeUtterance, type RowA } from "./layerA";
import { summariseA } from "./metrics";

/** The same screen the cook would be on, so the AI gets the context it gets in the app. Nothing personal. */
const SCREEN = {
  dish: "Dal tadka",
  page: "cook",
  now: "Heat 1 tbsp ghee, add 1 tsp jeera and a pinch of hing, let it splutter, then pour over the dal.",
  next: "Simmer 2 minutes, add salt to taste and garnish with coriander.",
  ingredients: ["salt: to taste", "haldi: ½ tsp", "water: 3 cups", "hing: a pinch", "jeera: 1 tsp", "ghee: 1 tbsp"],
  actions: ["next", "back", "repeat", "timer", "Help!", "video", "ingredients"],
};

/** The AI's answer as the same label the rules use ("howMuch:salt", "timerAdd:2", "none"). */
export function labelOfIntent(out: { action?: string; item?: string | null; number?: number | null }): string {
  const a = out.action ?? "none";
  if (a === "howMuch") return `howMuch:${(out.item ?? "").toLowerCase().split(/\s+/)[0] ?? ""}`;
  if (a === "timerAdd") return `timerAdd:${out.number ?? ""}`;
  return a;
}

export const askIntent = (text: string) =>
  intent(
    new Request("http://eval.local/api/intent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "eval-speech" },
      body: JSON.stringify({ text, stage: "cook", screen: SCREEN, items: ["salt", "haldi", "water", "hing", "jeera", "ghee"] }),
    }),
  );

/**
 * Layer A: every utterance through the on-device rules (free), and — when `withAi` — the ones the rules hand
 * to the AI through the real /api/intent handler, tagged "eval". Stops paying once `budgetUsd` is spent.
 */
export async function runSpeechA(withAi: boolean, budgetUsd: number): Promise<SpeechDoc["layerA"]> {
  const rows: RowA[] = UTTERANCES.map(routeUtterance);
  const aiMs: number[] = [];
  const sink: SinkRow[] = [];
  if (withAi) {
    await runTagged(
      "eval",
      async () => {
        for (const r of rows.filter((x) => x.route === "ai")) {
          const spent = sink.reduce((s, x) => s + Number(x.costUsd || 0), 0);
          if (spent >= budgetUsd) break;
          const t = Date.now();
          try {
            const out = (await (await askIntent(r.text)).json()) as { action?: string; item?: string | null; number?: number | null };
            r.actual = labelOfIntent(out);
          } catch {
            r.actual = "error";
          }
          r.ms = Date.now() - t;
          aiMs.push(r.ms);
          const e = r.expected;
          r.ok = e === "none" ? r.actual === "none" : r.actual === e || (e.startsWith("howMuch:") && r.actual.startsWith("howMuch:") && r.actual.includes(e.split(":")[1].slice(0, 4)));
        }
      },
      "eval-speech",
      sink,
    );
  }
  return summariseA(rows, aiMs, sink.reduce((s, x) => s + Number(x.costUsd || 0), 0));
}
