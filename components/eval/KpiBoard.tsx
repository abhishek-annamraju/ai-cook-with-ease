"use client";
import clsx from "clsx";
import type { GoldenCase } from "@/eval/golden/schema";
import { headlines, type Kpi, type KpiState } from "@/lib/eval/kpis";

const STATE: Record<KpiState, { icon: string; word: string; cls: string }> = {
  pass: { icon: "✅", word: "on target", cls: "border-leaf/40 bg-leaf-soft" },
  fail: { icon: "✗", word: "below target", cls: "border-chilli/50 bg-chilli-soft" },
  info: { icon: "ℹ", word: "reported", cls: "border-border bg-surface" },
  "not run": { icon: "–", word: "not run yet", cls: "border-dashed border-border bg-surface text-muted" },
};

type Golden = GoldenCase & { openQuestions: string[] };

/** The top of /test: what's in the test set, and every KPI with its target. */
export function KpiBoard({ golden, kpis, statusOf, speechPhrases, audioClips, lastRun }: { golden: Golden[]; kpis: Kpi[]; statusOf: (id: string) => string; speechPhrases: number; audioClips: number; lastRun: string | null }) {
  const toVerify = golden.reduce((n, c) => n + c.openQuestions.length, 0);
  const groups = ["Recipes", "Cost & speed", "Voice"] as const;
  const passed = kpis.filter((k) => k.state === "pass").length;
  const judged = kpis.filter((k) => k.state === "pass" || k.state === "fail").length;
  const headline = headlines(kpis);
  return (
    <section aria-labelledby="kpi-h" className="grid gap-3 lg:grid-cols-[minmax(16rem,22rem)_1fr]">
      <div className="card p-4">
        <h2 className="font-display text-lg font-bold">Test set</h2>
        <p className="text-xs text-muted">Real YouTube videos, scored against what is said or shown in them.</p>
        <ul className="mt-2 space-y-1 text-sm">
          {golden.map((c) => (
            <li key={c.id} className="flex items-start gap-2">
              <span className="w-6 shrink-0 font-bold">{c.slot}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate" title={c.title}>{c.title}</span>
                <span className="block text-xs text-muted">
                  {c.difficulty}
                  {c.openQuestions.length ? ` · ${c.openQuestions.length} to verify` : ""}
                </span>
              </span>
              <span className="shrink-0 text-xs font-semibold">{statusOf(c.id)}</span>
            </li>
          ))}
        </ul>
        <ul className="mt-3 space-y-0.5 border-t border-border pt-2 text-xs text-muted">
          <li>{speechPhrases} voice phrases (English, Hindi, Hinglish; incl. TV and chatter that must not trigger)</li>
          <li>{audioClips} audio clips: synthetic voices × quiet, 20, 10, 5 dB kitchen noise</li>
          <li>{toVerify ? `${toVerify} ground-truth fields still to verify` : "Ground truth complete"}</li>
        </ul>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 id="kpi-h" className="font-display text-lg font-bold">KPIs</h2>
          <p className="text-sm text-muted">
            {judged ? `${passed}/${judged} on target` : "Press Start testing to fill these in"}
            {lastRun ? ` · last run ${lastRun}` : ""}
          </p>
        </div>
        {judged ? (
          <div className="grid gap-2 text-sm md:grid-cols-2">
            <p className="rounded-xl border border-leaf/40 bg-leaf-soft p-2">
              <b><span aria-hidden>✅ </span>What&rsquo;s working: </b>
              {headline.working.length ? headline.working.join(" · ") : "nothing on target yet"}
            </p>
            <p className={clsx("rounded-xl border p-2", headline.fixing.length ? "border-chilli/50 bg-chilli-soft" : "border-border bg-surface")}>
              <b><span aria-hidden>✗ </span>What needs fixing: </b>
              {headline.fixing.length ? headline.fixing.join(" · ") : "nothing below target"}
            </p>
          </div>
        ) : null}
        {groups.map((g) => (
          <div key={g}>
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{g}</h3>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
              {kpis
                .filter((k) => k.group === g)
                .map((k) => {
                  const s = STATE[k.state];
                  return (
                    <li key={k.id} className={clsx("rounded-xl border p-2", s.cls)}>
                      <p className="text-xs">{k.label}</p>
                      <p className="font-mono text-lg font-bold">
                        {k.state !== "not run" && <span aria-hidden className="mr-1 text-sm">{s.icon}</span>}
                        {k.value}
                        <span className="sr-only"> ({s.word})</span>
                      </p>
                      <p className="text-[11px] text-muted">target {k.target}</p>
                      {k.hint ? <p className="text-[11px] text-muted">{k.hint}</p> : null}
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
