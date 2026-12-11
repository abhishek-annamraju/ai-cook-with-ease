"use client";
import { useMemo, useState } from "react";
import { USD_TO_INR } from "@/lib/money";
import { DEFAULT_ASSUMPTIONS, unitEconomics, type Assumptions } from "@/lib/unitEconomics";

const SAMPLE_AI_COST = 1.4; // ₹ per recipe, used until the real figure is loaded from the cost logs

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const pct = (n: number) => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;

type Field = { k: keyof Omit<Assumptions, "aiCostPerRecipe">; label: string; step: number; percent?: boolean };
const FIELDS: Field[] = [
  { k: "activeCooks", label: "Monthly active cooks", step: 1000 },
  { k: "importsPerCook", label: "Imports per cook / month", step: 1 },
  { k: "proConversion", label: "Paid conversion", step: 0.005, percent: true },
  { k: "householdShare", label: "Household share of paid", step: 0.05, percent: true },
  { k: "proMonthly", label: "Pro ₹/month (blended)", step: 10 },
  { k: "getItClickRate", label: "“Get it” click rate", step: 0.01, percent: true },
  { k: "storeConversion", label: "Store order rate", step: 0.01, percent: true },
  { k: "basket", label: "Average basket ₹", step: 50 },
  { k: "commission", label: "Affiliate commission", step: 0.005, percent: true },
  { k: "sponsoredPerCook", label: "Sponsored views / free cook", step: 1 },
  { k: "cpm", label: "Sponsored CPM ₹", step: 10 },
  { k: "cacheHitRate", label: "Imports already cached", step: 0.05, percent: true },
];

/** Demo revenue view: illustrative numbers you can change on a call; AI cost per recipe is real (cost logs). */
export function RevenueDashboard() {
  const [a, setA] = useState(DEFAULT_ASSUMPTIONS);
  const [key, setKey] = useState("");
  const [real, setReal] = useState<{ perRecipe: number; recipes: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ai = real?.perRecipe ?? SAMPLE_AI_COST;
  const r = useMemo(() => unitEconomics({ ...a, aiCostPerRecipe: ai }), [a, ai]);

  async function loadReal(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch("/api/admin/costs", { headers: { "x-admin-passkey": key }, cache: "no-store" });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Failed");
      // Everything a recipe cost: parsing plus its questions, versions and translation.
      const per = (j.perRecipe as Array<{ total: number }>) ?? [];
      const avgUsd = per.length ? per.reduce((s, x) => s + x.total, 0) / per.length : j.avgPerRecipe;
      const n = per.length || j.recipes || 0;
      if (!n || !avgUsd) throw new Error("No recipes in the cost logs yet — keeping the sample figure. Import a recipe and load again.");
      setReal({ perRecipe: avgUsd * USD_TO_INR, recipes: n });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-4 px-4 py-6 lg:px-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Revenue (demo)</h1>
        <p className="font-semibold text-chilli">Illustrative: mock numbers for walking through unit economics. No real payments, sponsors or partners.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section className="card space-y-2 p-4" aria-labelledby="assume-h">
          <h2 id="assume-h" className="font-display text-xl font-bold">Assumptions</h2>
          {FIELDS.map((f) => (
            <label key={f.k} className="flex items-center justify-between gap-3 text-sm">
              <span>{f.label}</span>
              <span className="flex items-center gap-1">
                <input
                  type="number"
                  step={f.percent ? f.step * 100 : f.step}
                  min={0}
                  value={f.percent ? +(a[f.k] * 100).toFixed(2) : a[f.k]}
                  onChange={(e) => setA({ ...a, [f.k]: (Number(e.target.value) || 0) / (f.percent ? 100 : 1) })}
                  className="!min-h-[32px] w-28 !py-1 text-right"
                />
                <span className="w-4 text-muted">{f.percent ? "%" : ""}</span>
              </span>
            </label>
          ))}
          <div className="border-t border-border pt-2 text-sm">
            <p>
              <b>AI cost per recipe: ₹{ai.toFixed(2)}</b>{" "}
              {real ? <span className="text-leaf">real, average of {real.recipes} recipes in the cost logs</span> : <span className="text-muted">sample — load the real figure:</span>}
            </p>
            {!real && (
              <form onSubmit={loadReal} className="mt-1 flex gap-2">
                <label htmlFor="rev-pk" className="sr-only">Admin passkey</label>
                <input id="rev-pk" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Admin passkey" className="!min-h-[36px] flex-1 !py-1" autoComplete="off" />
                <button className="btn btn-ghost btn-sm" disabled={!key}>Load</button>
              </form>
            )}
            {error && <p role="alert" className="mt-1 font-semibold text-chilli">{error}</p>}
          </div>
        </section>

        <div className="space-y-4">
          <section className="card p-4" aria-labelledby="funnel-h">
            <h2 id="funnel-h" className="mb-2 font-display text-xl font-bold">A month, illustrated</h2>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Imports", r.funnel.imports.toLocaleString("en-IN")],
                ["Paid (Pro + Household)", `${r.funnel.paid.toLocaleString("en-IN")} (${r.funnel.household} Household)`],
                ["Affiliate clicks", r.funnel.affiliateClicks.toLocaleString("en-IN")],
                ["Sponsored impressions", r.funnel.sponsoredImpressions.toLocaleString("en-IN")],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-surface-2 p-3">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="font-mono text-lg font-bold">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="card p-4" aria-labelledby="pl-h">
            <h2 id="pl-h" className="mb-2 font-display text-xl font-bold">Revenue vs AI cost</h2>
            <table className="w-full text-sm">
              <tbody>
                {[
                  ["Subscriptions", r.revenue.subscriptions],
                  ["Affiliate (store links)", r.revenue.affiliate],
                  ["Sponsored (labelled, outside cook mode)", r.revenue.sponsored],
                ].map(([k, v]) => (
                  <tr key={k as string} className="border-t border-border">
                    <td className="py-1.5">{k}</td>
                    <td className="text-right font-mono">{rupees(v as number)}</td>
                    <td className="w-16 text-right text-muted">{pct((v as number) / Math.max(1, r.totalRevenue))}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-foreground font-bold">
                  <td className="py-1.5">Total revenue</td>
                  <td className="text-right font-mono">{rupees(r.totalRevenue)}</td>
                  <td />
                </tr>
                <tr className="border-t border-border">
                  <td className="py-1.5">AI cost ({Math.round(r.funnel.imports * (1 - a.cacheHitRate)).toLocaleString("en-IN")} new recipes × ₹{ai.toFixed(2)}; cached ones are free)</td>
                  <td className="text-right font-mono">−{rupees(r.aiCost)}</td>
                  <td />
                </tr>
                <tr className="border-t-2 border-foreground font-bold">
                  <td className="py-1.5">Gross margin (after AI)</td>
                  <td className="text-right font-mono">{rupees(r.totalRevenue - r.aiCost)}</td>
                  <td className="text-right">{pct(r.grossMargin)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-3 text-sm text-muted">
              Per active cook: {rupees(r.revenuePerCook)} revenue vs ₹{r.aiCostPerCook.toFixed(2)} AI cost. Subscriptions alone cover AI cost at {pct(r.breakEvenConversion)} paid conversion.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
