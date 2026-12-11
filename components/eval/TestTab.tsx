"use client";
import { Fragment, useCallback, useMemo, useState } from "react";
import clsx from "clsx";
import { Dialog } from "@/components/ui/Dialog";
import type { GoldenCase } from "@/eval/golden/schema";
import type { CaseRun } from "@/lib/eval/runCase";
import { MISS_LABEL, missCounts, type MetricId, type MissReason } from "@/lib/eval/score";
import { MARK, ingredientDiff } from "@/lib/eval/diff";
import { buildMarkdown, summarise, type ResultsDoc, type SessionRun, type SpeechDoc } from "@/lib/eval/report";
import type { GoldenOverride } from "@/lib/eval/golden";
import { SpeechPanel } from "./SpeechPanel";
import { GroundTruthEditor } from "./GroundTruthEditor";
import { ManualChecklist } from "./ManualChecklist";
import { KpiBoard } from "./KpiBoard";
import { kpis } from "@/lib/eval/kpis";
import { ttsChecks } from "@/lib/eval/ttsCheck";
import { UTTERANCES } from "@/lib/eval/speech/utterances";
import fixtures from "@/eval/speech/fixtures/manifest.json";

const AUDIO_CLIPS = fixtures.fixtures.length * (fixtures.snrDb.length + 1);

type Golden = GoldenCase & { openQuestions: string[] };
interface Data {
  golden: Golden[];
  overrides: Record<string, GoldenOverride>;
  results: ResultsDoc;
  speech: SpeechDoc | null;
  checklist: Record<string, boolean>;
  pricingLastChecked: string;
  maxUsd: number;
}

const COLS: Array<[MetricId, string]> = [["recall", "Recall"], ["quantities", "Qty"], ["honesty", "Honesty"], ["steps", "Steps"], ["timestamps", "Times"], ["cues", "Cues"], ["scaling", "2×"], ["diet", "Diet"]];
const STATUS: Record<string, { icon: string; cls: string }> = {
  "not run": { icon: "–", cls: "bg-surface-2 text-muted" },
  running: { icon: "…", cls: "bg-sky-soft" },
  pass: { icon: "✅", cls: "bg-leaf-soft text-leaf" },
  partial: { icon: "◐", cls: "bg-haldi-soft" },
  "pending review": { icon: "?", cls: "bg-sky-soft" },
  fail: { icon: "✗", cls: "bg-chilli-soft text-chilli" },
  provider_error: { icon: "⚠", cls: "bg-chilli text-white" },
  "needs ground truth": { icon: "?", cls: "bg-surface-2" },
};
const money = (x: number | null | undefined, d = 4) => (x == null ? "–" : `$${x.toFixed(d)}`);
const secs = (ms: number | null | undefined) => (ms == null ? "–" : `${(ms / 1000).toFixed(1)} s`);

function Chip({ status }: { status: string }) {
  const s = STATUS[status] ?? STATUS["not run"];
  return (
    <span className={clsx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold", s.cls)}>
      <span aria-hidden>{s.icon}</span> {status.replace("_", " ")}
    </span>
  );
}

function MetricCell({ run, k }: { run?: CaseRun; k: MetricId }) {
  const m = run?.score.metrics[k];
  if (!m) return <td className="px-2 text-center text-muted">–</td>;
  if (m.pending) return <td className="px-2 text-center text-xs text-muted" title={m.detail.join("\n")}>– pending</td>;
  const mark = m.status === "pass" ? "✅" : m.status === "fail" ? "✗" : "–";
  const word = m.status === "pass" ? "pass" : m.status === "fail" ? "fail" : "n/a";
  return (
    <td className={clsx("px-2 text-center", m.status === "fail" && "text-chilli")} title={m.detail.join("\n")}>
      <span aria-hidden>{mark}</span>
      <span className="sr-only">{word}</span> {m.value != null ? `${Math.round(m.value * 100)}%` : ""}
      {m.status === "na" && m.value == null && !m.secondary ? <span className="sr-only">not applicable</span> : null}
      {m.secondary ? <span className="block text-[10px] text-muted">{m.secondary}</span> : null}
      {m.critical && m.status === "fail" ? <span className="block text-[10px] font-bold">CRITICAL</span> : null}
    </td>
  );
}

/** /test: golden-set evaluation on the real pipeline, speech tests, cost and time per recipe. Admin only. */
export function TestTab() {
  const [key, setKey] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState<Record<string, string>>({}); // id → last progress line
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | { ids: string[]; mode: "first" | "cached"; totalUsd: number; maxUsd: number }>(null);
  const [raw, setRaw] = useState(false);
  // "Start testing": one confirm, then every suite in order. phase = what is running now (null = idle).
  const [suite, setSuite] = useState<null | { totalUsd: number; maxUsd: number; cases: number; aiPhrases: number }>(null);
  const [phase, setPhase] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<string | null>(null);
  const headers = useMemo(() => ({ "x-admin-passkey": key, "content-type": "application/json" }), [key]);

  const load = useCallback(async () => {
    setError(null);
    const r = await fetch("/api/eval/results", { headers, cache: "no-store" });
    const j = await r.json();
    if (!r.ok) return setError(j.error ?? "Failed");
    setData(j);
  }, [headers]);

  async function ask(ids: string[], mode: "first" | "cached") {
    const r = await fetch(`/api/eval/run?ids=${ids.join(",")}&mode=${mode}`, { headers });
    const j = await r.json();
    if (!r.ok) return setError(j.error ?? "Failed");
    setConfirm({ ids, mode, totalUsd: j.totalUsd, maxUsd: j.maxUsd });
  }

  /** Runs the cases one by one; returns the ids that produced a recipe, and whether the budget stopped it. */
  async function run(ids: string[], mode: "first" | "cached", runId = `${mode}${Date.now()}`): Promise<{ recipes: string[]; stopped: boolean }> {
    setConfirm(null);
    const recipes: string[] = [];
    let stopped = false;
    for (const id of ids) {
      setRunning((m) => ({ ...m, [id]: "Starting…" }));
      try {
        const res = await fetch("/api/eval/run", { method: "POST", headers, body: JSON.stringify({ id, mode, runId, confirm: true }) });
        if (!res.ok || !res.body) {
          const j = await res.json().catch(() => ({}));
          setRunning((m) => ({ ...m, [id]: `✗ ${j.error ?? res.status}` }));
          if (res.status === 402) {
            stopped = true; // over the run budget: stop the whole run
            break;
          }
          continue;
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines.filter(Boolean)) {
            const ev = JSON.parse(line);
            if (ev.type === "progress") setRunning((m) => ({ ...m, [id]: `${(ev.atMs / 1000).toFixed(1)} s · ${ev.message}` }));
            if (ev.type === "result") {
              setData((d) => (d ? { ...d, results: { ...d.results, [id]: { ...d.results[id], [mode]: ev.run } } } : d));
              if (ev.run?.outcome?.kind === "recipe") recipes.push(id);
            }
            if (ev.type === "error") setRunning((m) => ({ ...m, [id]: `✗ ${ev.error}` }));
          }
        }
        setRunning((m) => {
          const next = { ...m };
          if (!String(next[id]).startsWith("✗")) delete next[id];
          return next;
        });
      } catch (e) {
        setRunning((m) => ({ ...m, [id]: `✗ ${e instanceof Error ? e.message : "failed"}` }));
      }
    }
    return { recipes, stopped };
  }

  /** The estimate for everything "Start testing" does, shown once before anything is spent. */
  async function askSuite() {
    setError(null);
    const [cases, speech] = await Promise.all([fetch(`/api/eval/run?ids=${data!.golden.map((c) => c.id).join(",")}&mode=first`, { headers }), fetch("/api/eval/speech", { headers })]);
    const c = await cases.json();
    const sp = await speech.json();
    if (!cases.ok || !speech.ok) return setError(c.error ?? sp.error ?? "Couldn't estimate the run");
    const sessionUsd = data!.results[data!.golden[0].id]?.session?.costUsd ?? 0.01;
    setSuite({ totalUsd: c.totalUsd + sessionUsd + sp.totalUsd, maxUsd: c.maxUsd, cases: data!.golden.length, aiPhrases: sp.aiPhrases });
  }

  /** Every suite, in order, sharing one budget (EVAL_MAX_USD): recipes → cached re-run → a cook session → voice. */
  async function startSuite() {
    setSuite(null);
    const runId = `suite${Date.now()}`;
    const ids = data!.golden.map((c) => c.id);
    try {
      setPhase(`1/4 · Running ${ids.length} videos through the real pipeline`);
      const first = await run(ids, "first", runId);
      if (first.stopped) return setError("Stopped: the run reached its budget (EVAL_MAX_USD).");
      if (first.recipes.length) {
        setPhase(`2/4 · Re-running ${first.recipes.length} from the cache (should cost $0)`);
        await run(first.recipes, "cached", runId);
        setPhase("3/4 · Cook session: read aloud, 3 questions, Help!, less oil, Hindi view");
        await runSession(first.recipes[0], runId);
      }
      setPhase(`4/4 · Voice: ${UTTERANCES.length} phrases through the rules, unclear ones to the AI`);
      const r = await fetch("/api/eval/speech", { method: "POST", headers, body: JSON.stringify({ layer: "A", withAi: true, confirm: true, runId }) });
      const sp = await r.json();
      if (r.ok) setData((d) => (d ? { ...d, speech: sp as SpeechDoc } : d));
      else setError(sp.error ?? "Voice test failed");
      setLastRun(new Date().toLocaleString());
    } finally {
      setPhase(null);
    }
  }

  async function runSession(id: string, runId?: string) {
    setRunning((m) => ({ ...m, [id]: "Cook session: questions, Help!, a version, Hindi view…" }));
    const r = await fetch("/api/eval/run", { method: "POST", headers, body: JSON.stringify({ id, mode: "session", confirm: true, runId }) });
    const j = await r.json();
    setRunning((m) => {
      const next = { ...m };
      delete next[id];
      return next;
    });
    if (!r.ok) return setError(j.error ?? "Failed");
    setData((d) => (d ? { ...d, results: { ...d.results, [id]: { ...d.results[id], session: j.session as SessionRun } } } : d));
  }

  function download(name: string, text: string, type: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!data)
    return (
      <div className="mx-auto max-w-md space-y-3 px-4 py-10">
        <h1 className="font-display text-3xl font-bold">Test</h1>
        <p className="text-muted">Golden-set evaluation. Admin only: a run spends real money.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
          className="flex gap-2"
        >
          <label htmlFor="test-pk" className="sr-only">Admin passkey</label>
          <input id="test-pk" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Admin passkey" className="flex-1" autoComplete="off" />
          <button className="btn btn-primary" disabled={!key}>Open</button>
        </form>
        {error && <p role="alert" className="font-semibold text-chilli">{error}</p>}
      </div>
    );

  const s = summarise(data.results);
  const ids = data.golden.map((c) => c.id);
  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-4 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Test</h1>
          <p className="text-sm text-muted">
            Real production pipeline on {data.golden.length - 1} golden videos + 1 refusal. Ground truth = what&rsquo;s said or shown in the video; the written recipe is the backup. Evaluation calls are tagged &ldquo;eval&rdquo; and never count as real use. Budget per run: {money(data.maxUsd, 2)} (EVAL_MAX_USD). Prices last checked {data.pricingLastChecked}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-primary" disabled={Boolean(phase)} onClick={() => void askSuite()}>
            {phase ? "Testing…" : "Start testing"}
          </button>
          <button className="btn btn-ghost btn-sm" disabled={Boolean(phase)} onClick={() => void ask(ids, "first")}>Recipes only</button>
          <button className="btn btn-ghost btn-sm" disabled={Boolean(phase)} onClick={() => void ask(ids, "cached")}>Re-run cached</button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              const speech = data.speech ? { ...data.speech, tts: ttsChecks(data.golden, data.results) } : null;
              download("results.md", buildMarkdown(data.golden, data.results, speech, data.checklist), "text/markdown");
              download("results.json", JSON.stringify({ exportedAt: new Date().toISOString(), summary: s, golden: data.golden, results: data.results, speech, checklist: data.checklist }, null, 2), "application/json");
            }}
          >
            Export report
          </button>
        </div>
      </div>
      {error && <p role="alert" className="font-semibold text-chilli">{error}</p>}

      {phase && (
        <p role="status" className="rounded-xl bg-sky-soft px-3 py-2 text-sm font-semibold">
          <span aria-hidden>⏳ </span>
          {phase}
        </p>
      )}

      {/* Everything that matters, on top: the test set and every KPI with its target. */}
      <KpiBoard
        golden={data.golden}
        kpis={kpis(data.golden, data.results, data.speech)}
        statusOf={(id) => (running[id] ? "running…" : (data.results[id]?.first?.score.status ?? "not run").replace("_", " "))}
        speechPhrases={UTTERANCES.length}
        audioClips={AUDIO_CLIPS}
        lastRun={lastRun ?? (data.speech?.ranAt ? data.speech.ranAt.slice(0, 16).replace("T", " ") : null)}
      />

      {/* §3.1 overview */}
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs text-muted">
            <tr>
              <th className="px-2 py-2">#</th>
              <th className="px-2">Difficulty</th>
              <th className="px-2">Video</th>
              <th className="px-2">Status</th>
              <th className="px-2">Verdict</th>
              <th className="px-2" title="Only “app wrong” counts against the app; the rest is for review">Misses</th>
              {COLS.map(([, l]) => <th key={l} className="px-2 text-center">{l}</th>)}
              <th className="px-2 text-right">Cost</th>
              <th className="px-2 text-right">Time</th>
              <th className="px-2">Cached</th>
              <th className="px-2" />
            </tr>
          </thead>
          <tbody>
            {data.golden.map((c) => {
              const r = data.results[c.id]?.first;
              const cached = data.results[c.id]?.cached;
              const status = running[c.id] ? "running" : r?.score.status ?? (c.openQuestions.includes("url") ? "needs ground truth" : "not run");
              return (
                <Fragment key={c.id}>
                  <tr className="border-t border-border align-top">
                    <td className="px-2 py-2 font-bold">{c.slot}</td>
                    <td className="px-2">{c.difficulty}</td>
                    <td className="max-w-[18rem] px-2">
                      {c.url ? <a className="underline" href={c.url} target="_blank" rel="noopener">{c.title}</a> : c.title}
                      <span className="block text-xs text-muted">{c.channel}{c.openQuestions.length ? ` · to verify: ${c.openQuestions.length}` : ""}</span>
                      {running[c.id] && <span className="block text-xs font-semibold text-primary" aria-live="polite">{running[c.id]}</span>}
                    </td>
                    <td className="px-2"><Chip status={status} /></td>
                    <td className="max-w-[16rem] px-2 text-xs">
                      <b>{r?.score.verdict ?? "–"}</b>
                      {r?.score.verdictReason ? <span className="block text-muted">{r.score.verdictReason.replace(/^[^:]+:\s*/, "")}</span> : null}
                    </td>
                    <td className="whitespace-nowrap px-2 text-xs"><MissCell run={r} /></td>
                    {COLS.map(([k]) => <MetricCell key={k} run={r} k={k} />)}
                    <td className="px-2 text-right font-mono">{money(r?.costUsd)}{r?.costUnknown ? "*" : ""}</td>
                    <td className="px-2 text-right font-mono">{secs(r?.timeMs)}</td>
                    <td className="px-2 text-xs">{cached ? `${money(cached.costUsd)} · ${secs(cached.timeMs)}${cached.costUsd > 0 ? " ⚠ not $0" : ""}` : "–"}</td>
                    <td className="whitespace-nowrap px-2">
                      <button className="btn btn-ghost btn-sm !min-h-[32px]" disabled={Boolean(running[c.id])} onClick={() => void ask([c.id], "first")}>Run</button>
                      <button className="btn btn-ghost btn-sm !min-h-[32px]" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>{open === c.id ? "Hide" : "Details"}</button>
                    </td>
                  </tr>
                  {open === c.id && (
                    <tr>
                      <td colSpan={16} className="bg-surface/60 px-3 py-3">
                        <CaseDetail golden={c} first={r} cached={cached} session={data.results[c.id]?.session} raw={raw} setRaw={setRaw} onSession={() => void runSession(c.id)} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            <tr className="border-t-2 border-foreground bg-surface-2 text-xs font-semibold">
              <td className="px-2 py-2" colSpan={3}>Summary</td>
              <td className="px-2" colSpan={2}>
                {data.golden.filter((c) => data.results[c.id]?.first?.score.verdict === "usable").length} usable ·{" "}
                {data.golden.filter((c) => data.results[c.id]?.first?.score.verdict === "usable, needs review").length} need review ·{" "}
                {data.golden.filter((c) => data.results[c.id]?.first?.score.verdict === "usable, fix needed").length} fix needed
              </td>
              <td className="whitespace-nowrap px-2">
                {(() => {
                  const t = data.golden.reduce((acc, c) => {
                    const n = missCounts(data.results[c.id]?.first?.score);
                    for (const k of Object.keys(acc) as MissReason[]) acc[k] += n[k];
                    return acc;
                  }, missCounts(undefined));
                  return `✗ ${t.app_wrong} app · ? ${t.wording_mismatch + t.gt_unverified + t.extra_in_video} review`;
                })()}
              </td>
              {COLS.map(([k]) => {
                const vals = data.golden.map((c) => data.results[c.id]?.first?.score.metrics[k]?.value).filter((v): v is number => v != null);
                return <td key={k} className="px-2 text-center">{vals.length ? `${Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100)}%` : "–"}</td>;
              })}
              <td className="px-2 text-right font-mono">{money(Object.values(data.results).reduce((a, r) => a + (r.first?.costUsd ?? 0), 0))}</td>
              <td className="px-2 text-right font-mono">{secs(s.medianTimeMs)}</td>
              <td className="px-2" colSpan={2}>{s.cachedAvgCostUsd != null ? money(s.cachedAvgCostUsd) : "–"}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">Hover a metric for its details. * = a model without a known price (shown as unknown, never as $0).</p>

      <SpeechPanel headers={headers} speech={data.speech} onSaved={(speech) => setData({ ...data, speech })} />
      <ManualChecklist headers={headers} value={data.checklist} onSaved={(checklist) => setData({ ...data, checklist })} />
      <GroundTruthEditor headers={headers} golden={data.golden} overrides={data.overrides} onSaved={() => void load()} />

      <Dialog open={Boolean(suite)} onClose={() => setSuite(null)} title="Start testing">
        {suite && (
          <div className="space-y-3 text-sm">
            <p>Runs, in order, with real AI calls (tagged &ldquo;eval&rdquo;, never counted as real use):</p>
            <ol className="list-decimal space-y-0.5 pl-5">
              <li>{suite.cases} videos through the real pipeline, scored against the ground truth</li>
              <li>The same videos again from the cache (should cost $0)</li>
              <li>One scripted cook session (questions, Help!, less oil, Hindi view)</li>
              <li>{UTTERANCES.length} voice phrases; {suite.aiPhrases} unclear ones go to the AI</li>
            </ol>
            <p>
              Estimated <b>{money(suite.totalUsd, 3)}</b>. Everything stops at {money(suite.maxUsd, 2)} (EVAL_MAX_USD). Audio tests with a microphone run from the command line (<code>scripts/speech</code>); their last results show here.
            </p>
            <div className="flex gap-2">
              <button className="btn btn-primary" onClick={() => void startSuite()}>Start</button>
              <button className="btn btn-ghost" onClick={() => setSuite(null)}>Cancel</button>
            </div>
          </div>
        )}
      </Dialog>
      <Dialog open={Boolean(confirm)} onClose={() => setConfirm(null)} title={confirm?.mode === "cached" ? "Re-run from the cache" : "Run with real AI calls"}>
        {confirm && (
          <div className="space-y-3">
            <p>
              {confirm.ids.length} case{confirm.ids.length > 1 ? "s" : ""} · estimated <b>{money(confirm.totalUsd, 3)}</b>
              {confirm.mode === "cached" ? " (cache hits should cost nothing)" : ""}. A run stops if it passes {money(confirm.maxUsd, 2)}.
            </p>
            <div className="flex gap-2">
              <button className="btn btn-primary" onClick={() => void run(confirm.ids, confirm.mode)}>Run</button>
              <button className="btn btn-ghost" onClick={() => setConfirm(null)}>Cancel</button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

function MissCell({ run }: { run?: CaseRun }) {
  if (!run?.score.misses) return <span className="text-muted">–</span>;
  const n = missCounts(run.score);
  const review = n.wording_mismatch + n.gt_unverified + n.extra_in_video;
  return (
    <span title={(Object.keys(n) as MissReason[]).map((k) => `${MISS_LABEL[k]}: ${n[k]}`).join("\n")}>
      <span className={clsx(n.app_wrong && "font-bold text-chilli")}><span aria-hidden>✗</span> {n.app_wrong} app</span>
      <span className="block text-muted"><span aria-hidden>?</span> {review} review</span>
    </span>
  );
}

/** Every miss, by reason: what the app got wrong first, then what a person should look at. */
function MissList({ score }: { score: CaseRun["score"] }) {
  const misses = score.misses ?? [];
  if (!misses.length) return null;
  const order: MissReason[] = ["app_wrong", "wording_mismatch", "gt_unverified", "extra_in_video"];
  return (
    <div className="space-y-2">
      {order.map((reason) => {
        const xs = misses.filter((x) => x.reason === reason);
        if (!xs.length) return null;
        return (
          <div key={reason}>
            <h3 className={clsx("text-sm font-semibold", reason === "app_wrong" && "text-chilli")}>
              {reason === "app_wrong" ? "App wrong (counts)" : `Needs review: ${MISS_LABEL[reason].toLowerCase()} (not counted)`} · {xs.length}
            </h3>
            <ul className="list-disc space-y-0.5 pl-5 text-sm">
              {xs.map((x, i) => (
                <li key={i}>
                  <span className="text-xs text-muted">{x.metric}</span> {x.text}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function CaseDetail({ golden, first, cached, session, raw, setRaw, onSession }: { golden: Golden; first?: CaseRun; cached?: CaseRun; session?: SessionRun; raw: boolean; setRaw: (v: boolean) => void; onSession: () => void }) {
  if (!first) return <p className="text-muted">Not run yet.{golden.openQuestions.length ? ` Still to verify: ${golden.openQuestions.join(", ")}.` : ""}</p>;
  const diff = first.recipe ? ingredientDiff(golden, first.recipe) : [];
  const comps = [...new Set(diff.map((d) => d.component))];
  const maxMs = Math.max(1, first.timeMs);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section aria-label="Findings" className="space-y-2">
        {first.score.verdictReason ? <p className="text-sm font-semibold">{first.score.verdictReason}</p> : null}
        <MissList score={first.score} />
        <h3 className="font-semibold">Findings</h3>
        <ul className="list-disc space-y-0.5 pl-5 text-sm">{first.score.findings.length ? first.score.findings.map((f, i) => <li key={i}>{f}</li>) : <li>No issues.</li>}</ul>
        <h3 className="pt-2 font-semibold">Traps</h3>
        <ul className="space-y-0.5 text-sm">
          {first.score.traps.map((t) => (
            <li key={t.trap}>
              <span aria-hidden>{t.result === "passed" ? "✅" : t.result === "tripped" ? "✗" : "–"}</span> {t.result}: {t.trap}
            </li>
          ))}
        </ul>
        <h3 className="pt-2 font-semibold">Metrics</h3>
        <ul className="space-y-1 text-xs">
          {Object.entries(first.score.metrics).map(([k, m]) => (
            <li key={k}>
              <b>{k}</b> {m.pending ? "pending ground truth" : m.status}{m.value != null ? ` (${Math.round(m.value * 100)}%)` : ""}{m.secondary ? ` · ${m.secondary}` : ""}{m.critical && m.status === "fail" ? " · CRITICAL" : ""}
              {m.detail.length ? <span className="block text-muted">{m.detail.join(" · ")}</span> : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Cost and time" className="space-y-2">
        <h3 className="font-semibold">Waterfall · {secs(first.timeMs)} · {money(first.costUsd)}{first.escalated ? " · escalated" : ""}</h3>
        <ul className="space-y-1 text-xs">
          {first.stages.map((st, i) => (
            <li key={i} className="grid grid-cols-[8rem_1fr_4rem] items-center gap-2">
              <span className="truncate">{st.stage}</span>
              <span className="relative h-3 rounded bg-surface-2" aria-hidden>
                <span className="absolute inset-y-0 rounded bg-primary/70" style={{ left: `${(st.atMs / maxMs) * 100}%`, width: `${Math.max(1, (st.ms / maxMs) * 100)}%` }} />
              </span>
              <span className="text-right font-mono">{secs(st.ms)}</span>
            </li>
          ))}
        </ul>
        <table className="w-full text-xs">
          <thead className="text-left text-muted"><tr><th>AI call</th><th>Model</th><th className="text-right">ms</th><th className="pr-3 text-right">$</th><th>Status</th></tr></thead>
          <tbody>
            {first.calls.map((x, i) => (
              <tr key={i} className={clsx("border-t border-border", x.status !== "ok" && "text-chilli")}>
                <td>{x.purpose}{x.attempt > 1 ? " (retry)" : ""}</td>
                <td className="font-mono">{x.provider}/{x.model}</td>
                <td className="text-right font-mono">{x.ms}</td>
                <td className="pr-3 text-right font-mono">{x.priceKnown ? x.costUsd.toFixed(5) : "unknown"}</td>
                <td>{x.status}{x.errorCode ? ` ${x.errorCode}` : ""}{x.errorMessage ? `: ${x.errorMessage}` : ""}</td>
              </tr>
            ))}
            {!first.calls.length && <tr><td colSpan={5} className="text-muted">No AI calls{first.cached ? " (served from the cache)" : ""}.</td></tr>}
          </tbody>
        </table>
        <p className="text-xs">
          First run {money(first.costUsd)} in {secs(first.timeMs)} (first progress at {secs(first.firstProgressMs)}) · cached re-run {cached ? `${money(cached.costUsd)} in ${secs(cached.timeMs)}${cached.costUsd > 0 ? " ⚠ should be $0" : " ✅"}` : "not run yet"}.
        </p>
        <div className="pt-1">
          <button className="btn btn-ghost btn-sm" onClick={onSession} disabled={!first.recipe}>Run cook session</button>
          {session && (
            <table className="mt-2 w-full text-xs">
              <tbody>
                {session.calls.map((x, i) => (
                  <tr key={i} className="border-t border-border"><td>{x.what}</td><td className="text-right font-mono">{x.ms} ms</td><td className="text-right font-mono">{money(x.costUsd, 5)}</td><td>{x.status}</td></tr>
                ))}
                <tr className="border-t-2 border-foreground font-bold"><td>Cook session total</td><td /><td className="text-right font-mono">{money(session.costUsd, 4)}</td><td>{session.ttsNote}</td></tr>
              </tbody>
            </table>
          )}
        </div>
      </section>

      {first.recipe && (
        <section aria-label="Golden versus app" className="lg:col-span-2">
          <h3 className="mb-1 font-semibold">Golden vs app</h3>
          <p className="mb-2 text-xs text-muted">{Object.values(MARK).map((m) => `${m.icon} ${m.label}`).join(" · ")}</p>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {comps.map((comp) => (
              <table key={comp} className="w-full text-xs">
                <caption className="text-left font-bold">{comp}</caption>
                <thead className="text-left text-muted"><tr><th className="w-6" /><th>Golden</th><th>App</th></tr></thead>
                <tbody>
                  {diff.filter((d) => d.component === comp).map((d, i) => (
                    <tr key={i} className={clsx("border-t border-border", (d.mark === "wrong" || d.mark === "honesty" || d.mark === "missed" || d.mark === "invented") && "text-chilli")}>
                      <td aria-label={MARK[d.mark].label}><span aria-hidden>{MARK[d.mark].icon}</span></td>
                      <td>{d.gold}</td>
                      <td>{d.app}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
          <p className="mt-2 text-xs">
            App tags: {first.recipe.dietTags.join(", ") || "none"} · allergens: {first.recipe.allergens.join(", ") || "none"} · steps: {first.recipe.steps.length}
          </p>
        </section>
      )}

      <div className="lg:col-span-2">
        <button className="text-xs underline" onClick={() => setRaw(!raw)}>{raw ? "Hide" : "Show"} raw JSON</button>
        {raw && <pre className="mt-2 max-h-96 overflow-auto rounded-lg bg-surface-2 p-2 text-[11px]">{JSON.stringify({ score: first.score, calls: first.calls, stages: first.stages, recipe: first.recipe }, null, 2)}</pre>}
      </div>
    </div>
  );
}
