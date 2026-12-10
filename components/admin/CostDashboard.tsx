"use client";
import { useState } from "react";

interface Data {
  total: number;
  recipes: number;
  avgPerRecipe: number;
  p90PerRecipe: number;
  failures: number;
  byScope: Record<string, { calls: number; usd: number; tokensIn: number; tokensOut: number }>;
  byModel: Record<string, { calls: number; usd: number }>;
  recent: Array<{ at?: string; scope: string; recipeKey: string | null; label: string; provider: string; model: string; tokensIn: number; tokensOut: number; costUsd: number; ms: number; ok: boolean }>;
}

const usd = (n: number) => `$${n < 0.01 ? n.toFixed(4) : n.toFixed(3)}`;

/** Admin view of AI spend per recipe and per feature. The passkey lives in memory only for this tab. */
export function CostDashboard() {
  const [key, setKey] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
        <h1 className="font-display text-3xl font-bold">AI cost per recipe</h1>
        {data && <button className="btn btn-ghost btn-sm" onClick={() => load()}>↻ Refresh</button>}
      </div>
      {!data && (
        <form onSubmit={load} className="card max-w-md space-y-3 p-4">
          <label htmlFor="pk" className="block font-semibold">Admin passkey</label>
          <input id="pk" type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="current-password" className="w-full" />
          <button className="btn btn-primary" disabled={busy || !key}>{busy ? "Loading…" : "Show costs"}</button>
          {error && <p role="alert" className="font-semibold text-chilli">{error}</p>}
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
              <div key={k} className="card p-4">
                <p className="text-sm text-muted">{k}</p>
                <p className="font-mono text-2xl font-bold tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          <p className="shrink-0 text-sm text-muted">{data.failures} failed calls · estimates from tokens × list prices</p>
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
              <thead><tr className="text-left text-muted"><th className="py-1">When</th><th>Feature</th><th>Prompt</th><th>Recipe</th><th>ms</th><th className="text-right">$</th></tr></thead>
              <tbody>
                {data.recent.map((r, i) => (
                  <tr key={i} className="border-t border-border"><td className="py-1">{r.at?.slice(5, 16).replace("T", " ")}</td><td>{r.scope}{r.ok ? "" : " ✗"}</td><td>{r.label}</td><td className="max-w-[10ch] truncate">{r.recipeKey}</td><td>{r.ms}</td><td className="text-right font-mono">{usd(r.costUsd)}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
          </div>
        </>
      )}
    </div>
  );
}
