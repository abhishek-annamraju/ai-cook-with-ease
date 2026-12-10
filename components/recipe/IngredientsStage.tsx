"use client";
import { useState } from "react";
import clsx from "clsx";
import { formatQty, type MeasureSystem } from "@/lib/units";
import { DadiSays } from "@/components/ui/Dadi";
import { Qty, SOURCE_LABEL, qtyText } from "./Qty";
import { EvidenceDialog, SourceLegend } from "./parts";
import { RecipeGate, StageFooter, StageFrame } from "./Stage";
import { useRecipeFlow, type RecipeFlow } from "./useRecipeFlow";
import type { Ingredient, Recipe } from "@/lib/types";

/** Stage 2 — gather everything: one calm checklist, amounts with their source, and units you understand. */
export function IngredientsStage({ id, initial }: { id: string; initial: Recipe | null }) {
  const flow = useRecipeFlow(id, initial);
  return <RecipeGate flow={flow}>{(f) => <IngredientsBody f={f} />}</RecipeGate>;
}

function IngredientsBody({ f }: { f: RecipeFlow & { recipe: Recipe; original: Recipe } }) {
  const { id, recipe, original, prefs, checked, factor } = f;
  const [evidence, setEvidence] = useState<Ingredient | null>(null);
  const ings = recipe.ingredients.filter((i) => !i.removed);
  const sectionsById = new Map(recipe.sections.map((s) => [s.id, s]));
  // Group by section (Dal / Tadka / Masala…), keeping the creator's order.
  const groups: Array<{ key: string; title: string | null; items: Ingredient[] }> = [];
  for (const ing of ings) {
    const key = ing.section ?? "_";
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, title: ing.section ? sectionsById.get(ing.section)?.title ?? null : null, items: [] }));
    g.items.push(ing);
  }
  const done = ings.filter((i) => checked.has(i.id)).length;
  const all = done === ings.length;
  const firstEstimateId = (ings.find((i) => i.source === "ai_estimated") ?? ings.find((i) => i.source === "estimated_vague") ?? ings[0])?.id;

  return (
    <StageFrame
      id={id}
      current="ingredients"
      onGo={f.markStage}
      footer={
        <StageFooter
          back={{ href: `/r/${id}`, label: "Overview" }}
          next={{ href: `/r/${id}/prep`, label: all ? "Get ready" : "Next: get ready", tour: "next-stage" }}
          onNext={() => f.markStage("prep")}
          onBack={() => f.markStage("overview")}
          hint={all ? "Everything's here. Shabash!" : `${ings.length - done} still to gather`}
        />
      }
    >
      <section aria-labelledby="ing-title" className="flex flex-col gap-5 lg:h-full">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 id="ing-title" className="font-display text-3xl font-bold">Gather your ingredients</h1>
            <p className="text-lg text-muted">Tick each one as you put it on the counter.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {original.servings ? (
              <div className="flex items-center gap-1" role="group" aria-label="Servings">
                <span className="text-sm text-muted">Serves</span>
                <button className="btn btn-ghost btn-sm !min-h-[36px] !px-3" onClick={() => f.setServings((f.servings ?? original.servings!) - 1)} aria-label="Fewer servings">−</button>
                <output className="min-w-[2ch] text-center font-bold" aria-live="polite">{f.servings}</output>
                <button className="btn btn-ghost btn-sm !min-h-[36px] !px-3" onClick={() => f.setServings((f.servings ?? original.servings!) + 1)} aria-label="More servings">+</button>
              </div>
            ) : (
              f.mult !== 1 && <span className="chip">×{formatQty(f.mult)}</span>
            )}
            <div role="group" aria-label="Units" className="flex gap-1">
              {(["indian", "metric", "us"] as MeasureSystem[]).map((m) => (
                <button key={m} className="chip !min-h-[36px] !px-3 text-sm" aria-pressed={prefs.measure === m} onClick={() => prefs.set({ measure: m })}>
                  {m === "indian" ? "Katori" : m === "metric" ? "Grams" : "Cups"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={ings.length} aria-valuenow={done} aria-label="Ingredients gathered">
              <div className="h-full rounded-full bg-leaf transition-[width]" style={{ width: `${(done / Math.max(1, ings.length)) * 100}%` }} />
            </div>
            <span className="text-sm font-semibold">{done} of {ings.length} ready</span>
            <button className="text-sm font-semibold text-primary underline" onClick={() => f.setAllChecked(all ? [] : ings.map((i) => i.id))}>
              {all ? "Untick all" : "I have everything"}
            </button>
          </div>
          <SourceLegend />
        </div>

        <div className="card space-y-5 px-5 py-3 sm:px-6 lg:relative lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
          {groups.map((g) => (
            <section key={g.key} aria-label={g.title ?? "Ingredients"}>
              {g.title && <h2 className="mb-1 mt-2 text-sm font-bold uppercase tracking-wider text-muted">{g.title}</h2>}
              <ul className="grid gap-x-8 sm:grid-cols-2">
                {g.items.map((ing) => {
                  const on = checked.has(ing.id);
                  return (
                    <li key={ing.id} className="flex items-center gap-3 border-b border-border py-2 last:border-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-0">
                      <label className="flex min-h-[56px] flex-1 cursor-pointer items-center gap-4">
                        <input type="checkbox" className="!min-h-0 !w-7 h-7 shrink-0 accent-[var(--leaf)]" checked={on} onChange={() => f.toggleCheck(ing.id)} />
                        <span aria-hidden className="w-8 text-center text-2xl">{ing.icon ?? "•"}</span>
                        <span className={clsx("min-w-0 text-lg leading-tight", on && "text-muted line-through")}>
                          <span className="font-semibold">{ing.nameEn}</span>
                          {ing.name.toLowerCase() !== ing.nameEn.toLowerCase() && <span className="text-muted"> ({ing.name})</span>}
                          {ing.nameHi && <span className="block text-sm text-muted" lang="hi">{ing.nameHi}</span>}
                          {ing.prep && <span className="block text-sm text-muted">{ing.prep}</span>}
                          {ing.modifiedBy && <span className="block text-sm text-leaf">changed: {ing.note}</span>}
                        </span>
                      </label>
                      <button
                        className="min-h-[48px] shrink-0 rounded-xl px-2 text-right text-lg hover:bg-surface-2"
                        data-tour={ing.id === firstEstimateId ? "amount-estimate" : undefined}
                        onClick={() => setEvidence(ing)}
                        aria-label={`${ing.nameEn}: ${qtyText(ing, factor, prefs.measure)}. ${SOURCE_LABEL[ing.source].label}. Show where this came from.`}
                      >
                        <Qty ing={ing} factor={factor} system={prefs.measure} />
                        {ing.optional && <span className="block text-xs text-muted">optional</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        {all && <DadiSays mood="proud" size={44} className="lg:hidden">Everything&rsquo;s here. Shabash!</DadiSays>}
      </section>
      <EvidenceDialog ing={evidence} recipe={recipe} onClose={() => setEvidence(null)} />
    </StageFrame>
  );
}
