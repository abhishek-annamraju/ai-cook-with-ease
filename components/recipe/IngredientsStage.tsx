"use client";
import { groupByStep, groupByType } from "@/lib/recipe/groupIngredients";
import { IngIcon } from "@/components/ui/IngIcon";
import { useState } from "react";
import clsx from "clsx";
import { formatQty, type MeasureSystem } from "@/lib/units";
import { matchIngredient } from "@/lib/voice";
import { Nex } from "@/components/ui/Nex";
import { Qty, SOURCE_LABEL, qtyText } from "./Qty";
import { EvidenceDialog, SourceLegend } from "./parts";
import { RecipeGate, StageFooter, StageFrame } from "./Stage";
import { useRecipeFlow, type RecipeFlow } from "./useRecipeFlow";
import { servingsCommand } from "./voiceActions";
import { askSwap, saveSwap } from "@/lib/client/swap";
import { COMMON_ACTIONS, screenFor } from "@/lib/client/screenContext";
import type { Ingredient, Recipe } from "@/lib/types";

/** Stage 2 — gather everything: one calm checklist, amounts with their source, and units you understand. */
export function IngredientsStage({ id, initial }: { id: string; initial: Recipe | null }) {
  const flow = useRecipeFlow(id, initial);
  return <RecipeGate flow={flow}>{(f) => <IngredientsBody f={f} />}</RecipeGate>;
}

function IngredientsBody({ f }: { f: RecipeFlow & { recipe: Recipe; original: Recipe } }) {
  const { id, recipe, original, prefs, checked, factor } = f;
  const [evidence, setEvidence] = useState<Ingredient | null>(null);
  const [swapping, setSwapping] = useState<string | null>(null); // asking nex for a swap for this ingredient
  const [swapNote, setSwapNote] = useState<string | null>(null); // nex's last swap advice, shown on screen
  const ings = recipe.ingredients.filter((i) => !i.removed);
  // By kind (for gathering and spotting what's missing) or by cooking stage (Dal / Tadka / Masala…).
  const groups = prefs.ingredientView === "step" ? groupByStep(ings, recipe.sections) : groupByType(ings);
  const done = ings.filter((i) => checked.has(i.id) || i.swap?.skipped).length; // a skipped ingredient isn't needed
  const all = done === ings.length;
  const firstEstimateId = (ings.find((i) => i.source === "ai_estimated") ?? ings.find((i) => i.source === "estimated_vague") ?? ings[0])?.id;

  return (
    <StageFrame
      id={id}
      current="ingredients"
      onGo={f.markStage}
      voice={{
        // Short on arrival: the list is on screen. "What do I need?" reads what's still left.
        text: `${ings.length - done} things to gather. Tick them as you go, or ask me "what do I need?"`,
        next: { href: `/r/${id}/prep`, stage: "prep" },
        back: { href: `/r/${id}`, stage: "overview" },
        stage: "ingredients",
        recipe,
        screen: screenFor(recipe, {
          stage: "ingredients",
          factor,
          measure: prefs.measure,
          servings: f.servings,
          version: f.active?.summary ?? null,
          actions: [
            "Tick or untick each ingredient (checkboxes), or a whole group" + (groups.some((g) => g.title) ? `: ${groups.map((g) => g.title).filter(Boolean).join(", ")}` : ""),
            "I have everything (tick all)",
            "Units: Bowls / Grams / Cups",
            "Serves − / +",
            "Tap an amount to see where it came from",
            "Say an ingredient is missing to get a swap",
            "Next: get ready (Prepare page)",
            ...COMMON_ACTIONS,
          ],
          state: [`${done} of ${ings.length} ticked`, `still to gather: ${ings.filter((i) => !checked.has(i.id)).map((i) => i.name).join(", ") || "nothing"}`],
        }),
        // Group in [brackets] so the AI can tick a whole group ("all the dal ingredients").
        items: ings.map((i) => {
          const g = groups.find((x) => x.items.includes(i))?.title;
          return `${i.name}${i.nameSaid ? ` (${i.nameSaid})` : i.name !== i.nameEn ? ` (${i.nameEn})` : ""}${g ? ` [${g}]` : ""}`;
        }),
        onCommand: (c, say) => {
          if (c.type === "ingredients") {
            const left = ings.filter((i) => !checked.has(i.id));
            say(left.length ? `Still to gather: ${left.map((i) => `${qtyText(i, factor, prefs.measure)} ${i.name}`).join(", ")}.` : "You have everything. Say next when you're ready.");
            return true;
          }
          if (c.type === "howMuch") {
            const hit = matchIngredient(c.query, ings);
            say(hit ? `${hit.name}: ${qtyText(hit, factor, prefs.measure)}.` : "Which one? Say how much and the name.");
            return true;
          }
          if (c.type === "missing") {
            const hit = matchIngredient(c.query, ings);
            if (!hit) {
              say(`${c.query} isn't in this recipe, so you won't need it.`);
              return true;
            }
            if (checked.has(hit.id)) f.setAllChecked([...checked].filter((x) => x !== hit.id));
            // nex suggests a swap (or skip) and the list below changes to match.
            setSwapping(hit.id);
            void askSwap(f.original, hit, c.said).then(({ reply }) => {
              setSwapping(null);
              setSwapNote(reply);
              say(reply);
            });
            return true;
          }
          if (c.type === "check" || c.type === "uncheck") {
            const want = c.type === "check";
            const queries = [c.query, ...(c.more ?? [])];
            // "all dal ingredients", "everything for the tadka": a whole group.
            const groupHits = queries.flatMap((q) => {
              const ql = q.toLowerCase();
              if (!/\b(all|every|everything|ingredients|items|things|stuff|saare?|saari|sab)\b/.test(ql)) return [];
              const titleWords = (t: string) => t.toLowerCase().split(/[^a-z]+/).map((w) => w.replace(/s$/, ""));
              const g = [...groupByStep(ings, recipe.sections), ...groupByType(ings)].find((x) => x.title && ql.split(/[^a-z]+/).some((w) => w.length > 2 && titleWords(x.title!).includes(w.replace(/s$/, ""))));
              return g ? g.items : [];
            });
            const hits = groupHits.length ? groupHits : queries.map((q) => matchIngredient(q, ings)).filter((x): x is NonNullable<typeof x> => Boolean(x));
            const unique = [...new Map(hits.map((h) => [h.id, h])).values()];
            if (!unique.length) return "unresolved"; // the AI gets a look at the whole phrase
            const next = new Set(checked);
            for (const h of unique) {
              if (want) next.add(h.id);
              else next.delete(h.id);
            }
            f.setAllChecked([...next]);
            const left = ings.filter((i) => !next.has(i.id)).length;
            const groupName = groupHits.length ? groups.find((g) => g.items.includes(groupHits[0]))?.title : null;
            const names = groupName ? `All the ${groupName.toLowerCase()} things` : unique.map((h) => h.name).join(" and ");
            say(want ? (left <= 0 ? `${names}, ticked. That's everything!` : `${names}, ticked. ${left} to go.`) : `${names}, unticked.`);
            return true;
          }
          if (c.type === "checkAll") {
            // "Everything else is here": all but what they named.
            const skip = new Set((c.except ?? []).map((q) => matchIngredient(q, ings)?.id).filter(Boolean));
            f.setAllChecked(ings.filter((i) => !skip.has(i.id)).map((i) => i.id));
            const missing = ings.filter((i) => skip.has(i.id));
            say(missing.length ? `Ticked the rest. Still to get: ${missing.map((i) => i.name).join(", ")}.` : "Everything's ticked. Say next when you're ready.");
            return true;
          }
          return servingsCommand(c, f, say);
        },
      }}
      footer={
        <StageFooter
          back={{ href: `/r/${id}`, label: "Overview" }}
          next={{ href: `/r/${id}/prep`, label: all ? "Get ready" : "Next: get ready", tour: "next-stage" }}
          onNext={() => f.markStage("prep")}
          onBack={() => f.markStage("overview")}
          hint={all ? "Everything's here. Nice!" : `${ings.length - done} still to gather`}
        />
      }
    >
      <section aria-labelledby="ing-title" className="flex flex-col gap-2.5 lg:h-full">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <Nex mood={all ? "celebrate" : done === 0 ? "checklist" : "happy"} seed={done} size={56} />
            <div>
              <h1 id="ing-title" className="font-display text-2xl font-bold lg:text-3xl">Gather your ingredients</h1>
              <p className="text-muted" aria-live="polite">{swapNote ? <span className="text-foreground">💬 {swapNote}</span> : all ? "Everything's here. Nice!" : "Tick each one as you put it on the counter."}</p>
            </div>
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
            <div role="group" aria-label="Group ingredients" className="flex gap-1">
              {(["type", "step"] as const).map((v) => (
                <button key={v} className="chip !min-h-[36px] !px-3 text-sm" aria-pressed={prefs.ingredientView === v} onClick={() => prefs.set({ ingredientView: v })}>
                  {v === "type" ? "By type" : "By step"}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Units" className="flex gap-1">
              {(["indian", "metric", "us"] as MeasureSystem[]).map((m) => (
                <button key={m} className="chip !min-h-[36px] !px-3 text-sm" aria-pressed={prefs.measure === m} onClick={() => prefs.set({ measure: m })}>
                  {m === "indian" ? (prefs.language === "en" ? "Bowls" : "Katori") : m === "metric" ? "Grams" : "Cups"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex min-w-[16rem] flex-1 items-center gap-3">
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

        <div className="card space-y-2 px-5 py-2 sm:px-6 lg:relative lg:min-h-0 lg:flex-initial lg:overflow-y-auto lg:overscroll-contain">
          {groups.map((g) => (
            <section key={g.key} aria-label={g.title ?? "Ingredients"}>
              {g.title && <h2 className="mt-1 text-xs font-bold uppercase tracking-wider text-muted">{g.title}</h2>}
              <ul className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
                {g.items.map((ing) => {
                  const on = checked.has(ing.id);
                  return (
                    <li key={ing.id} className="flex items-center gap-2 border-b border-border/70 py-1">
                      <label className="flex min-h-[48px] flex-1 cursor-pointer items-center gap-3">
                        <input type="checkbox" className="!min-h-0 !w-6 h-6 shrink-0 accent-[var(--leaf)]" checked={on} onChange={() => f.toggleCheck(ing.id)} />
                        <IngIcon ing={ing} size={40} />
                        <span className={clsx("min-w-0 leading-tight", (on || ing.swap?.skipped) && "text-muted line-through")}>
                          <span className="font-semibold">{ing.name.toLowerCase() !== ing.nameEn.toLowerCase() ? ing.name : ing.nameEn}</span>
                          {ing.swap && (
                            <span className="block text-xs font-semibold text-leaf no-underline">
                              {ing.swap.skipped ? `skipped — ${ing.swap.note ?? "fine without it"}` : `instead of ${ing.swap.from}${ing.swap.note ? ` · ${ing.swap.note}` : ""}`}
                            </span>
                          )}
                          {ing.nameHi && prefs.language !== "en" && <span className="text-sm text-muted" lang="hi"> · {ing.nameHi}</span>}
                          {/* English view: the name is already English, so only the prep note goes underneath. */}
                          {(ing.prep || (prefs.language !== "en" && ing.name.toLowerCase() !== ing.nameEn.toLowerCase())) && (
                            <span className="block truncate text-xs text-muted">{[prefs.language !== "en" && ing.name.toLowerCase() !== ing.nameEn.toLowerCase() ? ing.nameEn : null, ing.prep].filter(Boolean).join(" · ")}</span>
                          )}
                          {ing.modifiedBy && <span className="block text-sm text-leaf">changed: {ing.note}</span>}
                        </span>
                      </label>
                      {ing.swap ? (
                        <button className="min-h-[44px] shrink-0 rounded-xl px-2 text-sm font-semibold text-primary hover:bg-surface-2" onClick={() => saveSwap(id, ing.id, null)} aria-label={`Undo the swap for ${ing.swap.from}`}>
                          ↩
                        </button>
                      ) : (
                        <button
                          className="min-h-[44px] shrink-0 rounded-xl px-1.5 text-muted hover:bg-surface-2 hover:text-foreground"
                          disabled={swapping === ing.id}
                          onClick={() => {
                            setSwapping(ing.id);
                            void askSwap(f.original, ing).then(({ reply }) => {
                              setSwapping(null);
                              setSwapNote(reply);
                            });
                          }}
                          aria-label={`Don't have ${ing.name}? Get a swap`}
                          title="Don't have it? Get a swap"
                        >
                          {swapping === ing.id ? "…" : "⇄"}
                        </button>
                      )}
                      <button
                        className="min-h-[44px] shrink-0 rounded-xl px-2 text-right hover:bg-surface-2"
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
      </section>
      <EvidenceDialog ing={evidence} recipe={recipe} onClose={() => setEvidence(null)} />
    </StageFrame>
  );
}
