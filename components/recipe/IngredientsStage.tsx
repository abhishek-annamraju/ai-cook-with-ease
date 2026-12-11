"use client";
import { groupByStep, groupByType } from "@/lib/recipe/groupIngredients";
import { IngIcon } from "@/components/ui/IngIcon";
import { GetItButton, SponsoredSwapCard } from "@/components/plans/Placements";
import { useLayoutEffect, useRef, useState } from "react";
import clsx from "clsx";
import { formatQty } from "@/lib/units";
import { matchIngredient } from "@/lib/voice";
import { Qty, SOURCE_LABEL, qtyText } from "./Qty";
import { spokenAmount, spokenHowMuch } from "@/lib/voiceAnswer";
import { EvidenceDialog } from "./parts";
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
  const [swapFor, setSwapFor] = useState<Ingredient | null>(null); // which ingredient that advice is about
  const ings = recipe.ingredients.filter((i) => !i.removed);
  // Long lists switch to a compact layout by themselves, so the whole list still fits one screen (no scrolling
  // with messy hands). Checked whenever the list or the window size changes; it only ever gets more compact.
  const listRef = useRef<HTMLDivElement>(null);
  const [dense, setDense] = useState(false);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const check = () => {
      if (el.scrollHeight > el.clientHeight + 2 && getComputedStyle(el).overflowY !== "visible") setDense(true);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ings.length]);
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
            say(left.length ? `Still to gather: ${left.map((i) => `${spokenAmount(i, factor, prefs.measure)} ${i.name}`).join(", ")}.` : "You have everything. Say next when you're ready.");
            return true;
          }
          if (c.type === "howMuch") {
            const hit = matchIngredient(c.query, ings);
            say(hit ? spokenHowMuch(hit, factor, prefs.measure) : "Which one? Say how much and the name.");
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
              setSwapFor(hit);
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
        />
      }
    >
      <section aria-labelledby="ing-title" className="flex flex-col gap-3 lg:h-full">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h1 id="ing-title" className="font-display text-2xl font-bold lg:text-3xl">Gather your ingredients</h1>
            {swapNote && (
              <p className="text-sm" aria-live="polite">
                💬 {swapNote}
              </p>
            )}
            {/* Below nex's own advice, never first; one per recipe; off on Pro unless chosen. */}
            {swapNote && swapFor && <SponsoredSwapCard recipeId={id} ingredientId={swapFor.id} ingredientName={swapFor.nameEn} />}
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={ings.length} aria-valuenow={done} aria-label="Ingredients gathered">
            <div className="h-full rounded-full bg-leaf transition-[width]" style={{ width: `${(done / Math.max(1, ings.length)) * 100}%` }} />
          </div>
          <span className="text-sm font-semibold" aria-live="polite">{all ? "All here!" : `${done} of ${ings.length}`}</span>
          <button className="text-sm font-semibold text-primary underline" onClick={() => f.setAllChecked(all ? [] : ings.map((i) => i.id))}>
            {all ? "Untick all" : "I have everything"}
          </button>
        </div>

        {/* Groups flow down columns (newspaper style) so a whole list fits one screen — no scrolling with messy hands. */}
        <div ref={listRef} className="card px-5 py-2 sm:px-6 lg:relative lg:min-h-0 lg:flex-initial lg:overflow-y-auto lg:overscroll-contain">
          <div className={clsx("sm:columns-2", dense ? "gap-x-6 lg:columns-3 2xl:columns-4" : "gap-x-8 xl:columns-3")}>
            {groups.map((g) => (
              <section key={g.key} aria-label={g.title ?? "Ingredients"} className="pb-1">
                {g.title && <h2 className={clsx("break-after-avoid text-xs font-bold uppercase tracking-wider text-muted", dense ? "pt-1" : "pt-1.5")}>{g.title}</h2>}
                <ul>
                  {g.items.map((ing, n) => {
                    const on = checked.has(ing.id);
                    const sub = [prefs.language !== "en" && ing.name.toLowerCase() !== ing.nameEn.toLowerCase() ? ing.nameEn : null, ing.prep].filter(Boolean).join(" · ");
                    const changed = ing.swap ? (ing.swap.skipped ? `skipped — ${ing.swap.note ?? "fine without it"}` : `instead of ${ing.swap.from}`) : ing.modifiedBy ? `changed: ${ing.note ?? ""}` : null;
                    return (
                      <li key={ing.id} className={clsx("group flex break-inside-avoid items-center gap-2 border-b border-border/60 last:border-0", n === 0 && "break-before-avoid")}>
                        <label className={clsx("flex min-w-0 flex-1 cursor-pointer items-center gap-2.5", dense ? "min-h-[36px]" : "min-h-[44px]")}>
                          <input type="checkbox" className="!min-h-0 !w-5 h-5 shrink-0 accent-[var(--leaf)]" checked={on} onChange={() => f.toggleCheck(ing.id)} />
                          <IngIcon ing={ing} size={dense ? 24 : 32} />
                          <span className={clsx("min-w-0 leading-tight", (on || ing.swap?.skipped) && "text-muted line-through")}>
                            <span className="font-semibold">{ing.name.toLowerCase() !== ing.nameEn.toLowerCase() ? ing.name : ing.nameEn}</span>
                            {ing.nameHi && prefs.language !== "en" && <span className="text-sm text-muted" lang="hi"> · {ing.nameHi}</span>}
                            {dense ? (
                              // Compact: the note becomes a mark (full text on hover / for screen readers).
                              changed && (
                                <span className="ml-1 text-xs font-bold text-leaf no-underline" title={changed}>
                                  <span aria-hidden>✎</span>
                                  <span className="sr-only"> {changed}</span>
                                </span>
                              )
                            ) : changed ? (
                              <span className="block truncate text-xs font-semibold text-leaf no-underline" title={ing.modifiedBy ? ing.note ?? undefined : ing.swap?.note ?? undefined}>{changed}</span>
                            ) : (
                              sub && <span className="block truncate text-xs text-muted">{sub}</span>
                            )}
                          </span>
                        </label>
                        {!on && !ing.swap?.skipped && (
                          // Unticked: find it in a store (search links). Shown on hover with a mouse, always on touch.
                          <GetItButton
                            name={ing.nameEn}
                            className={clsx("shrink-0 rounded-xl px-1.5 text-sm hover:bg-surface-2 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0", dense ? "min-h-[32px]" : "min-h-[40px]")}
                          />
                        )}
                        {ing.swap ? (
                          <button className={clsx("shrink-0 rounded-xl px-2 text-sm font-semibold text-primary hover:bg-surface-2", dense ? "min-h-[32px]" : "min-h-[40px]")} onClick={() => saveSwap(id, ing.id, null)} aria-label={`Undo the swap for ${ing.swap.from}`} title="Undo the swap">
                            ↩
                          </button>
                        ) : (
                          // Only on hover with a mouse (always there on touch screens): fewer marks on every row.
                          <button
                            className={clsx("shrink-0 rounded-xl px-1.5 text-muted hover:bg-surface-2 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0", dense ? "min-h-[32px]" : "min-h-[40px]")}
                            disabled={swapping === ing.id}
                            onClick={() => {
                              setSwapping(ing.id);
                              void askSwap(f.original, ing).then(({ reply }) => {
                                setSwapping(null);
                                setSwapNote(reply);
                                setSwapFor(ing);
                              });
                            }}
                            aria-label={`Don't have ${ing.name}? Get a swap`}
                            title="Don't have it? Get a swap"
                          >
                            {swapping === ing.id ? "…" : "⇄"}
                          </button>
                        )}
                        <button
                          className={clsx("shrink-0 rounded-xl px-1.5 text-right hover:bg-surface-2", dense ? "min-h-[32px]" : "min-h-[40px]")}
                          data-tour={ing.id === firstEstimateId ? "amount-estimate" : undefined}
                          onClick={() => setEvidence(ing)}
                          aria-label={`${ing.nameEn}: ${qtyText(ing, factor, prefs.measure)}. ${SOURCE_LABEL[ing.source].label}. Show where this came from.`}
                          title={SOURCE_LABEL[ing.source].label}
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
        </div>
      </section>
      <EvidenceDialog ing={evidence} recipe={recipe} onClose={() => setEvidence(null)} />
    </StageFrame>
  );
}
