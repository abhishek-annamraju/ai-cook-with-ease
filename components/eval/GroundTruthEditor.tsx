"use client";
import type { GoldenCase } from "@/eval/golden/schema";
import type { GoldenOverride } from "@/lib/eval/golden";

/** Ground-truth editor (§3.4): filled in by eval part 10. */
export function GroundTruthEditor({ golden }: { headers: Record<string, string>; golden: Array<GoldenCase & { openQuestions: string[] }>; overrides: Record<string, GoldenOverride>; onSaved: () => void }) {
  const open = golden.filter((c) => c.openQuestions.length);
  return (
    <section className="card p-4" aria-labelledby="gt-h">
      <h2 id="gt-h" className="font-display text-xl font-bold">Ground truth</h2>
      <p className="text-sm text-muted">{open.length} case{open.length === 1 ? "" : "s"} with fields still to verify.</p>
    </section>
  );
}
