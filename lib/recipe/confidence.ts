import type { Ingredient, QtySource, Step } from "@/lib/types";

const SOURCE_WEIGHT: Record<QtySource, number> = {
  creator_said: 1,
  on_screen: 1,
  converted: 0.95,
  estimated_vague: 0.75,
  ai_estimated: 0.45,
  unknown: 0.25,
};

/** Overall confidence: ingredient certainty (60%) + step certainty (40%), minus penalties for warnings. */
export function overallConfidence(ingredients: Ingredient[], steps: Step[], warnings: string[], inputPenalty = 0): number {
  if (!ingredients.length || !steps.length) return 0.1;
  const ingScore = ingredients.reduce((a, i) => a + clamp(i.confidence) * SOURCE_WEIGHT[i.source], 0) / ingredients.length;
  const stepScore = steps.reduce((a, s) => a + clamp(s.confidence), 0) / steps.length;
  const penalty = Math.min(0.25, warnings.length * 0.03) + inputPenalty;
  return round(clamp(ingScore * 0.6 + stepScore * 0.4 - penalty));
}

export const clamp = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
const round = (n: number) => Math.round(n * 100) / 100;

export function confidenceLabel(c: number): "high" | "medium" | "low" {
  return c >= 0.8 ? "high" : c >= 0.6 ? "medium" : "low";
}
