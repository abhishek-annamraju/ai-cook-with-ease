"use client";
import Link from "next/link";
import { inr } from "@/lib/money";
import { useState } from "react";
import { useDemo } from "@/lib/client/demo";
import { costMix, type CostMix, type RecipeCost } from "@/lib/costMix";
import { CostMixPanel, PerRecipeCosts } from "./CostMix";
import { AIModels } from "./AIModels";

interface Data {
  total: number;
  recipes: number;
  avgPerRecipe: number;
  p90PerRecipe: number;
  failures: number;
  storage?: "database" | "memory";
  dbError?: string | null;
  byScope: Record<string, { calls: number; usd: number; tokensIn: number; tokensOut: number }>;
  byModel: Record<string, { calls: number; usd: number }>;
  recent: Array<{ at?: string; scope: string; recipeKey: string | null; label: string; provider: string; model: string; tokensIn: number; tokensOut: number; costUsd: number; ms: number; ok: boolean }>;
  mix?: CostMix["mix"];
  perRecipe?: RecipeCost[];
  perQuestion?: CostMix["perQuestion"];
}

/** Sample activity log for demo mode, run through the same costMix() the server uses. */
const DEMO_LOG = (() => {
  const r = (recipeKey: string, scope: string, costUsd: number, channel?: "voice" | "text") => ({ recipeKey, scope, costUsd, channel });
  return [
    r("t_dal", "extract", 0.0104), r("t_dal", "intent", 0.0001, "voice"), r("t_dal", "intent", 0.0001, "voice"), r("t_dal", "nex", 0.0004, "voice"), r("t_dal", "nex", 0.0005, "voice"), r("t_dal", "nex", 0.0004, "voice"), r("t_dal", "nex", 0.0004, "text"), r("t_dal", "modify", 0.0021), r("t_dal", "translate", 0.0004),
    r("t_rajma", "extract", 0.0147), r("t_rajma", "nex", 0.0005, "voice"), r("t_rajma", "rescue", 0.0004), r("t_rajma", "nex", 0.0004, "text"),
    r("t_poha", "extract", 0.0105), r("t_poha", "nex", 0.0004, "text"), r("t_poha", "modify", 0.0021),
    r("t_chai", "extract", 0.0076), r("t_chai", "intent", 0.0001, "voice"), r("t_chai", "nex", 0.0003, "voice"),
    r("t_paratha", "extract", 0.0099), r("t_paratha", "rescue", 0.0004), r("t_paratha", "nex", 0.0005, "voice"), r("t_paratha", "translate", 0.0004),
  ];
})();
const DEMO_MIX = costMix(DEMO_LOG);
const DEMO_TITLES: Record<string, string> = { t_dal: "Dal Tadka", t_rajma: "Punjabi Rajma", t_poha: "Kanda Poha", t_chai: "Adrak Chai", t_paratha: "Aloo Paratha" };

/** Demo mode: numbers shaped like the measured eval run (eval/results.md), clearly marked as sample. */
const at = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const DEMO_DATA: Data = {
  total: DEMO_MIX.total,
  recipes: 5,
  avgPerRecipe: 0.01,
  p90PerRecipe: 0.0147,
  failures: 0,
  byScope: {
    extract: { calls: 15, usd: 0.0501, tokensIn: 14320, tokensOut: 13880 },
    modify: { calls: 2, usd: 0.0042, tokensIn: 1658, tokensOut: 672 },
    translate: { calls: 3, usd: 0.0012, tokensIn: 980, tokensOut: 708 },
    nex: { calls: 4, usd: 0.0016, tokensIn: 2576, tokensOut: 748 },
    rescue: { calls: 3, usd: 0.0012, tokensIn: 2004, tokensOut: 636 },
  },
  byModel: { "openai/gpt-5.4-mini": { calls: 7, usd: 0.0473 }, "openai/gpt-5.4-nano": { calls: 20, usd: 0.011 } },
  mix: DEMO_MIX.mix,
  perRecipe: DEMO_MIX.perRecipe.map((r) => ({ ...r, title: DEMO_TITLES[r.recipeKey] })),
  perQuestion: DEMO_MIX.perQuestion,
  recent: [
    { at: at(2), scope: "nex", recipeKey: "t_sample01", label: "nex_persona.v1", provider: "openai", model: "gpt-5.4-nano", tokensIn: 644, tokensOut: 187, costUsd: 0.0004, ms: 2557, ok: true },
    { at: at(5), scope: "extract", recipeKey: "t_sample01", label: "translate_names.v1", provider: "openai", model: "gpt-5.4-nano", tokensIn: 310, tokensOut: 160, costUsd: 0.0001, ms: 973, ok: true },
    { at: at(5), scope: "extract", recipeKey: "t_sample01", label: "eli5_and_cues.v1", provider: "openai", model: "gpt-5.4-nano", tokensIn: 1120, tokensOut: 930, costUsd: 0.0013, ms: 6292, ok: true },
    { at: at(6), scope: "extract", recipeKey: "t_sample01", label: "extract_recipe.v1", provider: "openai", model: "gpt-5.4-mini", tokensIn: 1418, tokensOut: 1755, costUsd: 0.0090, ms: 6644, ok: true },
    { at: at(40), scope: "modify", recipeKey: "t_sample02", label: "modifier.v1", provider: "openai", model: "gpt-5.4-mini", tokensIn: 829, tokensOut: 336, costUsd: 0.0021, ms: 2391, ok: true },
  ],
};

const usd = inr; // tracked in dollars, shown in rupees

/** Admin view of AI spend per recipe and per feature. The passkey lives in memory only for this tab. */
export function CostDashboard() {
  const [key, setKey] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const demo = useDemo();
  const [tab, setTab] = useState<"mix" | "calls" | "models">("mix");

  async function load(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/admin/costs", { headers: { "x-admin-passkey": key }, cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Failed");
      setData(j);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-4 px-4 py-6 lg:flex lg:h-full lg:flex-col lg:px-8 lg:py-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold">AI costs &amp; models</h1>
        {/* Admin-only navigation: the evaluation tab and the illustrative revenue view. */}
        <nav aria-label="Admin" className="flex flex-1 gap-3 text-sm font-semibold">
          <Link className="text-primary underline" href="/test">Test</Link>
          <Link className="text-primary underline" href="/admin/revenue">Revenue (demo)</Link>
        </nav>
        {data && <button className="btn btn-ghost btn-sm" onClick={() => load()}>↻ Refresh</button>}
      </div>
      {!data && (
        <form onSubmit={load} className="card max-w-md space-y-3 p-4">
          <label htmlFor="pk" className="block font-semibold">Admin passkey</label>
          <input id="pk" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="current-password" className="w-full" />
          <button className="btn btn-primary" disabled={busy || !key}>{busy ? "Loading…" : "Open admin"}</button>
          {error && <p role="alert" className="font-semibold text-chilli">{error}</p>}
          {demo && (
            <button type="button" className="btn btn-ghost w-full" onClick={() => setData(DEMO_DATA)}>🧪 Show sample numbers (demo)</button>
          )}
        </form>
      )}
      {data && (
        <>
          <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Total spend", usd(data.total)],
              ["Recipes extracted", String(data.recipes)],
              ["Avg per recipe", usd(data.avgPerRecipe)],
              ["p90 per recipe", usd(data.p90PerRecipe)],
            ].map(([k, v]) => (
              <div key={k} className="card px-4 py-2.5">
                <p className="text-xs text-muted">{k}</p>
                <p className="font-mono text-xl font-bold tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          <p className="shrink-0 text-sm text-muted">{data === DEMO_DATA ? "Sample numbers (demo) · " : ""}{data.failures} failed calls · estimates from tokens × list prices
            {data.storage === "memory" && <> · <strong className="text-foreground">not saved</strong>: no database set, so this resets on restart</>}
            {data.storage === "database" && (data.dbError ? <> · <strong className="text-foreground">database error</strong>: {data.dbError}</> : " · saved in the database")}
          </p>
          <div className="flex shrink-0 gap-2" role="tablist" aria-label="Views">
            <button role="tab" aria-selected={tab === "mix"} className="chip aria-selected:!bg-foreground aria-selected:!text-surface" onClick={() => setTab("mix")}>Activity mix</button>
            <button role="tab" aria-selected={tab === "calls"} className="chip aria-selected:!bg-foreground aria-selected:!text-surface" onClick={() => setTab("calls")}>Calls &amp; spend</button>
            <button role="tab" aria-selected={tab === "models"} className="chip aria-selected:!bg-foreground aria-selected:!text-surface" onClick={() => setTab("models")}>⚙️ AI models</button>
          </div>
          {tab === "models" && <AIModels passkey={key} demo={data === DEMO_DATA} />}
          {tab === "mix" && (
            <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:grid-rows-[minmax(0,1fr)]">
              <div className="lg:relative lg:min-h-0 lg:overflow-y-auto">
                {data.mix && data.perQuestion ? <CostMixPanel mix={data.mix} total={data.total} perQuestion={data.perQuestion} /> : <p className="text-muted">No activity yet.</p>}
              </div>
              <PerRecipeCosts rows={data.perRecipe ?? []} />
            </div>
          )}
          {tab === "calls" && (
          <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[1.1fr_0.9fr_1.6fr] lg:grid-rows-[minmax(0,1fr)]">
          <section className="card overflow-x-auto p-4 lg:min-h-0 lg:relative lg:overflow-y-auto">
            <h2 className="mb-2 font-bold">By feature</h2>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted"><th className="py-1">Feature</th><th>Calls</th><th>Tokens in</th><th>Tokens out</th><th className="text-right">Spend</th></tr></thead>
              <tbody>
                {Object.entries(data.byScope).sort((a, b) => b[1].usd - a[1].usd).map(([k, v]) => (
                  <tr key={k} className="border-t border-border"><td className="py-1 font-semibold">{k}</td><td>{v.calls}</td><td>{v.tokensIn.toLocaleString()}</td><td>{v.tokensOut.toLocaleString()}</td><td className="text-right font-mono">{usd(v.usd)}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="card overflow-x-auto p-4 lg:min-h-0 lg:relative lg:overflow-y-auto">
            <h2 className="mb-2 font-bold">By model</h2>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted"><th className="py-1">Model</th><th>Calls</th><th className="text-right">Spend</th></tr></thead>
              <tbody>
                {Object.entries(data.byModel).map(([k, v]) => (
                  <tr key={k} className="border-t border-border"><td className="py-1">{k}</td><td>{v.calls}</td><td className="text-right font-mono">{usd(v.usd)}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="card overflow-x-auto p-4 lg:min-h-0 lg:relative lg:overflow-y-auto">
            <h2 className="mb-2 font-bold">Latest calls</h2>
            <table className="w-full text-xs">
              <thead><tr className="text-left text-muted"><th className="py-1">When</th><th>Feature</th><th>Prompt</th><th>Recipe</th><th>ms</th><th className="text-right">₹</th></tr></thead>
              <tbody>
                {data.recent.map((r, i) => (
                  <tr key={i} className="border-t border-border"><td className="py-1">{r.at?.slice(5, 16).replace("T", " ")}</td><td>{r.scope}{r.ok ? "" : " ✗"}</td><td>{r.label}</td><td className="max-w-[10ch] truncate">{r.recipeKey}</td><td>{r.ms}</td><td className="text-right font-mono">{usd(r.costUsd)}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
          </div>
          )}
        </>
      )}
    </div>
  );
}
