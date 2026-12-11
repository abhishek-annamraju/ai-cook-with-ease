"use client";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { Dialog } from "@/components/ui/Dialog";
import type { SpeechDoc } from "@/lib/eval/report";

const pct = (x: number) => `${Math.round(x * 100)}%`;
type Row = SpeechDoc["layerA"]["rows"][number];

/** Speech tests (§5). Layer A: transcripts → the app's voice action, through the real rules (+ the real AI for what they hand over). */
export function SpeechPanel({ headers, speech, onSaved }: { headers: Record<string, string>; speech: SpeechDoc | null; onSaved: (s: SpeechDoc) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [estimate, setEstimate] = useState<{ aiPhrases: number; totalUsd: number; maxUsd: number } | null>(null);
  const [filter, setFilter] = useState<"all" | "wrong" | "ai">("wrong");

  const run = async (withAi: boolean) => {
    setEstimate(null);
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/eval/speech", { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ layer: "A", withAi, confirm: withAi }) });
      const doc = await res.json();
      if (!res.ok) throw new Error(doc.error || `HTTP ${res.status}`);
      onSaved(doc as SpeechDoc);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Speech run failed");
    } finally {
      setBusy(false);
    }
  };
  const askEstimate = async () => {
    const res = await fetch("/api/eval/speech", { headers });
    if (res.ok) setEstimate(await res.json());
    else setError(`HTTP ${res.status}`);
  };

  const a = speech?.layerA;
  const cmds = useMemo(() => a?.rows.filter((r) => r.expected !== "none") ?? [], [a]);
  const rows = useMemo(() => {
    const all = a?.rows ?? [];
    if (filter === "wrong") return all.filter((r) => !r.ok);
    if (filter === "ai") return all.filter((r) => r.route === "ai");
    return all;
  }, [a, filter]);
  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of a?.rows ?? []) m.set(r.group, [...(m.get(r.group) ?? []), r]);
    return [...m.entries()];
  }, [a]);

  return (
    <section className="card p-4" aria-labelledby="speech-h">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="speech-h" className="font-display text-xl font-bold">Speech · layer A (transcript → action)</h2>
        <span className="ml-auto" />
        <button className="btn btn-ghost" disabled={busy} onClick={() => run(false)}>
          Run rules (free)
        </button>
        <button className="btn btn-primary" disabled={busy} onClick={askEstimate}>
          Run with AI…
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">
        {busy ? "Running…" : speech ? `Last run ${speech.ranAt.slice(0, 16).replace("T", " ")}${speech.aiAsked ? " · with AI" : " · rules only: phrases for the AI count as not correct"}` : "Not run yet."}
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-sm font-bold text-chilli">
          ⚠ {error}
        </p>
      ) : null}

      {a ? (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
            <Stat label="Commands understood" value={`${cmds.filter((r) => r.ok).length}/${cmds.length}`} sub={pct(cmds.filter((r) => r.ok).length / Math.max(1, cmds.length))} good={cmds.filter((r) => r.ok).length / Math.max(1, cmds.length) >= 0.95} />
            <Stat label="False triggers" value={`${a.falseTriggers}`} sub={`of ${a.negatives} non-commands`} good={a.falseTriggers <= 1} />
            <Stat label="Free rules" value={pct(a.ruleShare)} sub={`${a.rows.filter((r) => r.route === "ai").length} to the AI`} />
            <Stat label="Median latency" value={`${a.medianRuleMs ?? "–"} ms`} sub={`AI ${a.medianAiMs ?? "–"} ms`} />
            <Stat label="AI cost" value={`$${a.aiCostUsd.toFixed(4)}`} sub="tagged eval" />
          </dl>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Accuracy by group</caption>
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1 pr-3 font-semibold">Group</th>
                  <th className="px-2 font-semibold">Right</th>
                  <th className="px-2 font-semibold">Via AI</th>
                </tr>
              </thead>
              <tbody>
                {groups.map(([g, rs]) => (
                  <tr key={g} className="border-t border-line">
                    <td className="py-1 pr-3">{g}</td>
                    <td className={clsx("px-2", rs.some((r) => !r.ok) && "text-chilli")}>
                      {rs.filter((r) => r.ok).length}/{rs.length}
                    </td>
                    <td className="px-2">{rs.filter((r) => r.route === "ai").length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex flex-wrap gap-1" role="group" aria-label="Show phrases">
            {(["wrong", "ai", "all"] as const).map((f) => (
              <button key={f} className={clsx("btn btn-ghost !min-h-0 px-3 py-1 text-xs", filter === f && "bg-surface-2 font-bold")} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === "wrong" ? "Not right" : f === "ai" ? "Sent to AI" : "All"}
              </button>
            ))}
          </div>
          <div className="mt-2 max-h-80 overflow-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Phrases</caption>
              <thead className="sticky top-0 bg-surface">
                <tr className="text-left text-muted">
                  <th className="py-1 pr-2 font-semibold">Said</th>
                  <th className="px-2 font-semibold">Expected</th>
                  <th className="px-2 font-semibold">Got</th>
                  <th className="px-2 font-semibold">Path</th>
                  <th className="px-2 font-semibold">ms</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="py-1 pr-2">
                      <span aria-hidden>{r.ok ? "✅" : "✗"}</span>
                      <span className="sr-only">{r.ok ? "right" : "not right"}</span> “{r.text}” <span className="text-xs text-muted">{r.lang}</span>
                    </td>
                    <td className="px-2">{r.expected}</td>
                    <td className={clsx("px-2", !r.ok && "font-bold text-chilli")}>{r.actual === "ai?" ? "not asked" : r.actual}</td>
                    <td className="px-2">{r.route}</td>
                    <td className="px-2">{r.ms}</td>
                  </tr>
                ))}
                {!rows.length ? (
                  <tr>
                    <td colSpan={5} className="py-2 text-muted">
                      Nothing here.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      <Dialog open={Boolean(estimate)} onClose={() => setEstimate(null)} title="Ask the AI for the unclear phrases">
        {estimate ? (
          <div className="space-y-3 text-sm">
            <p>
              {estimate.aiPhrases} phrases go to the voice-intent model. Estimated cost <b>${estimate.totalUsd.toFixed(4)}</b> (hard stop at ${estimate.maxUsd.toFixed(2)}).
            </p>
            <div className="flex justify-end gap-2">
              <button className="btn btn-ghost" onClick={() => setEstimate(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={() => run(true)}>
                Run
              </button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </section>
  );
}

function Stat({ label, value, sub, good }: { label: string; value: string; sub?: string; good?: boolean }) {
  return (
    <div className="rounded-xl bg-surface-2 p-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-bold">
        {good === undefined ? null : <span aria-hidden>{good ? "✅ " : "✗ "}</span>}
        {good === undefined ? null : <span className="sr-only">{good ? "on target: " : "below target: "}</span>}
        {value}
      </dd>
      {sub ? <dd className="text-xs text-muted">{sub}</dd> : null}
    </div>
  );
}
