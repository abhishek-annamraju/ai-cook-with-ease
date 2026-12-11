/** Loads the golden set and merges the PM's overrides (from the /test ground-truth editor). Pure merge, unit-tested. */
import v1 from "@/eval/golden/v1-manjula-poha.json";
import v2 from "@/eval/golden/v2-nisha-veg-poha.json";
import v3 from "@/eval/golden/v3-hebbars-dal-tadka.json";
import v4 from "@/eval/golden/v4-kabitas-poha-nashta.json";
import v5 from "@/eval/golden/v5-hebbars-pani-puri.json";
import r1 from "@/eval/golden/r1-refusal.json";
import type { GoldenCase, GoldenStep, Source } from "@/eval/golden/schema";

export const GOLDEN: GoldenCase[] = [v1, v2, v3, v4, v5, r1] as unknown as GoldenCase[];

/** What the editor can change. Everything optional; absent = keep the file's value. */
export interface GoldenOverride {
  url?: string;
  title?: string;
  durationSec?: number | null;
  uploadDate?: string | null;
  stepTimestamps?: Record<string, number | null>; // step idx → seconds
  steps?: Array<{ text: string; keywords: string[]; timestampSec?: number | null }>; // V4: written after watching
  verifyAnswers?: Record<string, { present: boolean; qty?: string | null; unit?: string | null; source?: Source }>; // ingredient name → answer
  notes?: string;
}

export function applyOverride(base: GoldenCase, o: GoldenOverride | null | undefined): GoldenCase {
  if (!o) return base;
  const c: GoldenCase = structuredClone(base);
  const resolved = new Set<string>();
  for (const k of ["url", "title", "durationSec", "uploadDate"] as const) {
    if (o[k] !== undefined) {
      (c as Record<string, unknown>)[k] = o[k];
      resolved.add(k);
    }
  }
  if (o.steps?.length) {
    c.steps = o.steps.map((s, i): GoldenStep => ({ idx: i + 1, text: s.text, keywords: s.keywords, timestampSec: s.timestampSec ?? null }));
    resolved.add("steps");
  }
  if (o.stepTimestamps) for (const s of c.steps) if (o.stepTimestamps[String(s.idx)] !== undefined) {
    s.timestampSec = o.stepTimestamps[String(s.idx)];
    s.verify = false;
  }
  if (o.verifyAnswers) {
    c.ingredients = c.ingredients.flatMap((g) => {
      const a = g.verify ? o.verifyAnswers![g.name] : undefined;
      if (!a) return [g];
      if (!a.present) return []; // confirmed not in the video: drop it (an app that adds it is then "invented")
      return [{ ...g, verify: false, qty: a.qty ?? g.qty, unit: a.unit ?? g.unit, source: a.source ?? g.source }];
    });
  }
  c.verifyFields = (c.verifyFields ?? []).filter((f) => !resolved.has(f));
  return c;
}

/** Still-open ground truth for a case: top-level fields, step timestamps and verify ingredients. */
export function openQuestions(c: GoldenCase): string[] {
  const out = [...(c.verifyFields ?? [])];
  if (c.steps.some((s) => s.verify && s.timestampSec == null)) out.push("step timestamps");
  for (const g of c.ingredients) if (g.verify) out.push(`ingredient: ${g.name}`);
  if (c.expectRefusal && !c.url) out.push("url");
  return [...new Set(out)];
}
