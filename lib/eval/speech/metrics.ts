import type { SpeechDoc } from "@/lib/eval/report";
import type { RowA } from "./layerA";

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
};

/**
 * Layer A numbers. A row the AI never answered (not run, or budget hit) counts as not correct — never as a pass.
 * A false trigger is a "none" utterance that the rules or the AI turned into an action.
 */
export function summariseA(rows: RowA[], aiMs: number[], aiCostUsd: number): SpeechDoc["layerA"] {
  const negatives = rows.filter((r) => r.expected === "none");
  const fired = (r: RowA) => r.actual !== "skip" && r.actual !== "none" && r.actual !== "ai?" && r.actual !== "error";
  return {
    total: rows.length,
    correct: rows.filter((r) => r.ok === true).length,
    falseTriggers: negatives.filter(fired).length,
    negatives: negatives.length,
    ruleShare: rows.length ? rows.filter((r) => r.route !== "ai").length / rows.length : 0,
    medianRuleMs: median(rows.filter((r) => r.route === "rule").map((r) => r.ms)),
    medianAiMs: median(aiMs),
    aiCostUsd,
    rows: rows.map((r) => ({ text: r.text, lang: r.lang, group: r.group, expected: r.expected, actual: r.actual, route: r.route, ok: r.ok === true, ms: r.ms })),
  };
}
