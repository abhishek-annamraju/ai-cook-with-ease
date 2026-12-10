"use client";
import { useState } from "react";
import { COST_CATEGORIES, type CostMix, type RecipeCost } from "@/lib/costMix";

/**
 * Categorical palette for the six activities — the dataviz reference palette (slots 1–6, fixed order),
 * validated on our ivory surface (#fffcf5): all checks pass; four slots are < 3:1 vs the surface, so every
 * value is also printed in the legend/table (never colour alone).
 */
const COLOR: Record<(typeof COST_CATEGORIES)[number]["key"], string> = {
  parsing: "#257de0",
  qaVoice: "#f47230",
  qaText: "#00b894",
  help: "#f2a600",
  versions: "#ee7fac",
  translation: "#008a17",
  voiceIntent: "#6a4ce2",
  speech: "#ec4647", // slot 8; 8-slot palette re-validated on #fffcf5
};

const usd = (n: number) => (n === 0 ? "$0" : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(3)}`);
const pct = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : "0%");

/** One horizontal stacked bar: share of spend by activity, with a hover readout. */
function MixBar({ by, total, height = 20, onHover }: { by: RecipeCost["by"]; total: number; height?: number; onHover?: (k: string | null) => void }) {
  const segs = COST_CATEGORIES.filter((c) => by[c.key].usd > 0);
  if (!total) return <div className="rounded bg-surface-2" style={{ height }} />;
  return (
    <div className="flex w-full overflow-hidden rounded" style={{ height }} onMouseLeave={() => onHover?.(null)}>
      {segs.map((c, i) => (
        <div
          key={c.key}
          role="img"
          aria-label={`${c.label}: ${usd(by[c.key].usd)} (${pct(by[c.key].usd, total)})`}
          tabIndex={onHover ? 0 : -1}
          onMouseEnter={() => onHover?.(c.key)}
          onFocus={() => onHover?.(c.key)}
          className="h-full"
          style={{
            width: `${(by[c.key].usd / total) * 100}%`,
            minWidth: 3,
            background: COLOR[c.key],
            borderRight: i < segs.length - 1 ? "2px solid var(--surface)" : undefined,
          }}
        />
      ))}
    </div>
  );
}

export function CostMixPanel({ mix, total, perQuestion }: { mix: CostMix["mix"]; total: number; perQuestion: CostMix["perQuestion"] }) {
  const [hover, setHover] = useState<string | null>(null);
  const h = COST_CATEGORIES.find((c) => c.key === hover);
  return (
    <section className="card space-y-4 p-4" aria-labelledby="mix-h">
      <h2 id="mix-h" className="font-bold">Where the money goes, by activity</h2>
      <div>
        <MixBar by={mix} total={total} height={22} onHover={setHover} />
        <p className="mt-1 h-5 text-sm text-muted" aria-live="polite">
          {h ? `${h.label}: ${usd(mix[h.key].usd)} · ${mix[h.key].calls} calls · ${pct(mix[h.key].usd, total)}` : "Hover a segment for details."}
        </p>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted">
            <th className="py-1 font-normal">Activity</th>
            <th className="font-normal">Calls</th>
            <th className="text-right font-normal">Spend</th>
            <th className="text-right font-normal">Share</th>
          </tr>
        </thead>
        <tbody>
          {COST_CATEGORIES.map((c) => (
            <tr key={c.key} className="border-t border-border">
              <td className="py-1">
                <span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: COLOR[c.key] }} aria-hidden />
                {c.label}
              </td>
              <td>{mix[c.key].calls}</td>
              <td className="text-right font-mono">{usd(mix[c.key].usd)}</td>
              <td className="text-right font-mono">{pct(mix[c.key].usd, total)}</td>
            </tr>
          ))}
          <tr className="border-t border-border text-muted">
            <td className="py-1">
              <span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm border border-border align-middle" aria-hidden />
              Reading aloud (browser voice)
            </td>
            <td>—</td>
            <td className="text-right font-mono">$0</td>
            <td className="text-right font-mono">0%</td>
          </tr>
        </tbody>
      </table>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-surface-2/70 px-3 py-2">
          <p className="text-xs text-muted">Avg per voice question</p>
          <p className="font-mono text-lg font-bold">{usd(perQuestion.voice)}</p>
        </div>
        <div className="rounded-xl bg-surface-2/70 px-3 py-2">
          <p className="text-xs text-muted">Avg per typed question</p>
          <p className="font-mono text-lg font-bold">{usd(perQuestion.text)}</p>
        </div>
      </div>
      <p className="text-xs text-muted">Reading aloud is free (browser voice). &ldquo;Speech to text&rdquo; is OpenAI hearing, paid only for the seconds someone is speaking (silence is never sent). Known commands are understood on the device ($0); only unrecognised phrases use the AI (&ldquo;Voice understanding&rdquo;), and questions to nex cost the same spoken or typed.</p>
    </section>
  );
}

export function PerRecipeCosts({ rows }: { rows: RecipeCost[] }) {
  return (
    <section className="card overflow-x-auto p-4 lg:relative lg:min-h-0 lg:overflow-y-auto" aria-labelledby="pr-h">
      <h2 id="pr-h" className="mb-2 font-bold">Cost per recipe, by activity</h2>
      {rows.length === 0 ? (
        <p className="text-muted">No recipe costs yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1 font-normal">Recipe</th>
              <th className="text-right font-normal">Parsing</th>
              <th className="text-right font-normal">Voice Q&amp;A</th>
              <th className="text-right font-normal">Typed Q&amp;A</th>
              <th className="text-right font-normal">Voice (hearing + AI)</th>
              <th className="text-right font-normal">Help!</th>
              <th className="text-right font-normal">Versions / Hindi</th>
              <th className="text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.recipeKey} className="border-t border-border align-top">
                <td className="max-w-[14rem] py-1.5 pr-2">
                  <span className="block truncate font-semibold">{r.title ?? r.recipeKey}</span>
                  <span className="mt-1 block">
                    <MixBar by={r.by} total={r.total} height={6} />
                  </span>
                </td>
                <td className="text-right font-mono">{usd(r.by.parsing.usd)}</td>
                <td className="text-right font-mono">
                  {usd(r.by.qaVoice.usd)}
                  {r.by.qaVoice.calls > 0 && <span className="block text-xs text-muted">{r.by.qaVoice.calls} asked</span>}
                </td>
                <td className="text-right font-mono">
                  {usd(r.by.qaText.usd)}
                  {r.by.qaText.calls > 0 && <span className="block text-xs text-muted">{r.by.qaText.calls} asked</span>}
                </td>
                <td className="text-right font-mono">
                  {usd(r.by.voiceIntent.usd + r.by.speech.usd)}
                  {r.by.speech.calls + r.by.voiceIntent.calls > 0 && (
                    <span className="block text-xs text-muted">{r.by.speech.calls} heard · {r.by.voiceIntent.calls} understood</span>
                  )}
                </td>
                <td className="text-right font-mono">{usd(r.by.help.usd)}</td>
                <td className="text-right font-mono">{usd(r.by.versions.usd + r.by.translation.usd)}</td>
                <td className="text-right font-mono font-bold">{usd(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
