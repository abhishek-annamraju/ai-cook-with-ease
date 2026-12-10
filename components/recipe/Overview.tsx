"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { useHydrated } from "@/lib/client/useHydrated";
import { resumeHref, useLibrary } from "@/lib/client/library";
import { streamExtract } from "@/lib/client/extract";
import { isDemoMode, simulateExtract } from "@/lib/client/demo";
import { confidenceLabel } from "@/lib/recipe/confidence";
import { formatQty, annotateTemperatures } from "@/lib/units";
import { MODIFIERS, type ModifierId } from "@/lib/ai/prompts/modifier";
import { Dadi } from "@/components/ui/Dadi";
import { Qty } from "./Qty";
import { VideoEmbed } from "./VideoEmbed";
import { ShareMenu } from "./ShareMenu";
import { FeedbackDialog } from "./FeedbackDialog";
import { NotesList, RenameDialog, TimeToTable } from "./parts";
import { RecipeGate, StageFooter, StageFrame } from "./Stage";
import { useRecipeFlow, type RecipeFlow } from "./useRecipeFlow";
import type { Recipe } from "@/lib/types";

const MOD_ORDER: ModifierId[] = ["less_oil", "healthier", "less_spicy", "vrat", "ghar_ka", "restaurant", "no_onion_garlic", "jain", "abroad"];

/** Stage 1 — what we're making: the dish, who made it, how long, how many, and anything to know first. */
export function RecipeOverview({ id, initial }: { id: string; initial: Recipe | null }) {
  const flow = useRecipeFlow(id, initial);
  return <RecipeGate flow={flow}>{(f) => <OverviewBody f={f} />}</RecipeGate>;
}

type ReadyFlow = RecipeFlow & { recipe: Recipe; original: Recipe };

function OverviewBody({ f }: { f: ReadyFlow }) {
  const { id, recipe, original, active, progress } = f;
  const hydrated = useHydrated();
  const lib = useLibrary();
  const [showNotes, setShowNotes] = useState(false);
  const [showMods, setShowMods] = useState(Boolean(active));
  const [modBusy, setModBusy] = useState<ModifierId | null>(null);
  const [modError, setModError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const lowConfidence = useMemo(() => {
    if (!hydrated) return false;
    try {
      return Boolean(JSON.parse(sessionStorage.getItem(`gk-last-${id}`) ?? "null")?.lowConfidence);
    } catch {
      return false;
    }
  }, [hydrated, id]);

  const conf = recipe.extraction.overallConfidence;
  const level = confidenceLabel(conf);
  const unsure = lowConfidence || level === "low";
  const notes = [...recipe.extraction.warnings, ...recipe.gaps];
  const estimates = recipe.ingredients.filter((i) => i.source === "ai_estimated" || i.source === "unknown").length;
  const isSaved = Boolean(f.saved?.saved);
  const resuming = progress && (progress.stepIdx > 0 || (progress.stage && progress.stage !== "overview"));

  async function applyMod(m: ModifierId) {
    if (active?.mod === m) return f.setActive(null);
    setModBusy(m);
    setModError(null);
    try {
      const r = await fetch("/api/modify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipeId: id, recipe: original, modifier: m }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "error");
      if (!j.possible) setModError(j.summary || "This dish can't honestly be changed that way.");
      else f.setActive({ recipe: j.recipe as Recipe, mod: m, summary: j.summary as string, notes: (j.notes ?? []) as string[] });
    } catch (e) {
      setModError(e instanceof Error && e.message !== "error" ? e.message : "Couldn't change it right now. Try again in a moment.");
    } finally {
      setModBusy(null);
    }
  }

  async function lookAgain() {
    setRetrying("Watching it again, more carefully…");
    await (isDemoMode() ? simulateExtract : streamExtract)({ url: original.sourceUrl, retry: true }, (e) => {
      if (e.type === "progress") setRetrying(e.message);
      if (e.type === "done") {
        lib.remember(e.recipe);
        sessionStorage.setItem(`gk-last-${id}`, JSON.stringify({ lowConfidence: e.lowConfidence }));
        window.location.reload();
      }
      if (e.type === "error") setRetrying(`${e.message} ${e.hint ?? ""}`);
    });
  }

  return (
    <StageFrame
      id={id}
      current="overview"
      onGo={f.markStage}
      footer={<StageFooter next={{ href: `/r/${id}/ingredients`, label: "Gather ingredients", tour: "next-stage" }} onNext={() => f.markStage("ingredients")} hint={`${recipe.ingredients.filter((i) => !i.removed).length} ingredients · ${recipe.steps.length} steps`} />}
    >
      {resuming && (
        <div className="card mx-auto mb-6 flex max-w-3xl flex-wrap items-center gap-3 border-haldi bg-haldi-soft p-4">
          <Dadi mood="happy" size={44} />
          <p className="flex-1 font-semibold">Welcome back! Pick up where you left off?</p>
          <Link className="btn btn-primary btn-sm" href={resumeHref(id, progress)}>Continue</Link>
        </div>
      )}
      <article aria-labelledby="recipe-title" className="grid gap-8 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:gap-12">
        {/* Media / Dadi */}
        <div className="space-y-4">
          {recipe.videoId ? (
            <VideoEmbed videoId={recipe.videoId} title={recipe.title} thumbnailUrl={recipe.thumbnailUrl} />
          ) : (
            <div className="card grid place-items-center gap-4 px-6 py-10 text-center">
              <Dadi mood="proud" size={120} />
              {recipe.summary && <p className="max-w-sm font-display text-xl leading-snug">&ldquo;{recipe.summary}&rdquo;</p>}
            </div>
          )}
            <div className="flex flex-wrap items-center gap-2 print:hidden" aria-label="More actions">
            <button className="btn btn-ghost btn-sm" onClick={() => (isSaved ? lib.save(id, false) : setRenameOpen(true))}>{isSaved ? "★ Saved" : "☆ Save"}</button>
            <ShareMenu recipe={recipe} factor={f.factor} />
            <Link className="btn btn-ghost btn-sm" href={`/helper/${id}`}>🧑‍🍳 For my cook</Link>
            <details className="relative">
              <summary className="btn btn-ghost btn-sm list-none" aria-label="More">⋯</summary>
              <div className="card absolute right-0 z-10 mt-2 flex w-44 flex-col p-2">
                <button className="rounded-lg px-3 py-2 text-left hover:bg-surface-2" onClick={() => setFeedbackOpen(true)}>🚩 Report a problem</button>
                <button className="rounded-lg px-3 py-2 text-left hover:bg-surface-2" onClick={() => window.print()}>🖨 Print</button>
              </div>
            </details>
          </div>
          <p className="text-xs text-muted">{recipe.extraction.model || "AI"} · ${recipe.extraction.costUsd.toFixed(4)}{recipe.corrections ? ` · fixed by cooks ${recipe.corrections}×` : ""}</p>
        </div>

        {/* Details (first on phones) */}
        <div className="order-first space-y-5 lg:order-none">
          <header className="space-y-1">
            <h1 id="recipe-title" className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">{f.saved?.customName ?? recipe.title}</h1>
            {(recipe.titleHi || f.saved?.customName) && <p className="text-xl text-muted" lang={recipe.titleHi && !f.saved?.customName ? "hi" : undefined}>{f.saved?.customName ? recipe.title : recipe.titleHi}</p>}
            <p className="text-lg">
              by{" "}
              {recipe.creator.channelUrl ? (
                <a className="font-bold underline" href={recipe.creator.channelUrl} target="_blank" rel="noopener">{recipe.creator.name}</a>
              ) : (
                <b>{recipe.creator.name}</b>
              )}
              {recipe.sourceUrl.startsWith("http") && (
                <>
                  {" · "}
                  <a className="underline" href={recipe.sourceUrl} target="_blank" rel="noopener">
                    {recipe.platform === "youtube" ? "YouTube" : recipe.platform === "instagram" ? "Instagram" : "Original"} ↗
                  </a>
                </>
              )}
            </p>
            {recipe.videoId && recipe.summary && <p className="pt-2 text-lg text-muted">{recipe.summary}</p>}
          </header>

          <dl className="grid grid-cols-3 gap-3" data-tour="overview-facts">
            <div className="card p-4">
              <dt className="text-sm text-muted">⏱ Time</dt>
              <dd className="mt-1"><TimeToTable t={recipe.timeToTable} /></dd>
            </div>
            <div className="card p-4">
              <dt className="text-sm text-muted" id="serv-label">🍽 {original.servings ? "Serves" : "Amount"}</dt>
              <dd className="mt-1" role="group" aria-labelledby="serv-label">
                {original.servings ? (
                  <div className="flex items-center gap-1">
                    <button className="btn btn-ghost btn-sm !min-h-[36px] !px-3" onClick={() => f.setServings((f.servings ?? original.servings!) - 1)} aria-label="Fewer servings">−</button>
                    <output className="min-w-[2ch] text-center text-xl font-bold" aria-live="polite">{f.servings}</output>
                    <button className="btn btn-ghost btn-sm !min-h-[36px] !px-3" onClick={() => f.setServings((f.servings ?? original.servings!) + 1)} aria-label="More servings">+</button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {[0.5, 1, 2].map((m) => (
                      <button key={m} className="chip !min-h-[32px] !px-2" aria-pressed={f.mult === m} onClick={() => f.setMult(m)}>×{formatQty(m)}</button>
                    ))}
                  </div>
                )}
                {original.servingsSource === "ai_estimated" && <span className="text-xs text-estimate">my estimate</span>}
              </dd>
            </div>
            <div className="card p-4">
              <dt className="text-sm text-muted">🥗 Diet</dt>
              <dd className="mt-1 text-lg font-bold capitalize">{recipe.dietTags[0] ?? "—"}</dd>
              {recipe.allergens.length > 0 && <dd className="text-sm">⚠️ {recipe.allergens.join(", ")}</dd>}
              <dd className="text-xs text-muted">auto · not medical advice</dd>
            </div>
          </dl>

          <div className="space-y-2">
            {recipe.prepAhead.length > 0 && (
              <p className="flex items-start gap-2 rounded-xl border-2 border-haldi bg-haldi-soft px-4 py-3 text-lg">
                <span aria-hidden>⏰</span> <span><b>Start ahead:</b> {recipe.prepAhead[0]}</span>
              </p>
            )}
            <div className={clsx("rounded-xl px-4 py-3", unsure ? "border border-chilli bg-chilli-soft" : "bg-surface-2/70")}>
              <button className="flex w-full items-center gap-2 text-left" onClick={() => setShowNotes(!showNotes)} aria-expanded={showNotes}>
                <span className={clsx("font-semibold", level === "high" ? "text-leaf" : level === "low" ? "text-chilli" : "")}>
                  {level === "high" ? "✓" : level === "medium" ? "≈" : "!"} {Math.round(conf * 100)}% sure
                </span>
                <span className="flex-1 text-muted">{notes.length ? `· ${notes.length} thing${notes.length > 1 ? "s" : ""} I'm unsure about` : "· nothing unclear"}</span>
                {notes.length > 0 && <span aria-hidden>{showNotes ? "▴" : "▾"}</span>}
              </button>
              {showNotes && notes.length > 0 && (
                <div className="mt-2">
                  <NotesList notes={notes} />
                  {estimates > 0 && <p className="mt-1 text-sm text-muted">{estimates} amount{estimates > 1 ? "s are" : " is"} my guess — marked with a dotted line.</p>}
                  {recipe.platform === "youtube" && (unsure || estimates > 2) && (
                    <button className="btn btn-ghost btn-sm mt-2" onClick={lookAgain} disabled={Boolean(retrying)}>{retrying ? "Working…" : "🔍 Look again"}</button>
                  )}
                  {retrying && <p className="mt-1 text-sm" aria-live="polite">{retrying}</p>}
                </div>
              )}
            </div>
          </div>

          <section aria-labelledby="mod-title" data-tour="modifiers">
            {!showMods ? (
              <button id="mod-title" className="btn btn-ghost" onClick={() => setShowMods(true)}>✨ Make it my way</button>
            ) : (
              <div className="space-y-2">
                <h2 id="mod-title" className="font-display text-lg font-bold">✨ Make it my way</h2>
                <div className="flex flex-wrap gap-2">
                  {MOD_ORDER.map((m) => (
                    <button key={m} className="chip" aria-pressed={active?.mod === m} disabled={Boolean(modBusy)} onClick={() => applyMod(m)}>
                      {modBusy === m ? "…" : MODIFIERS[m].label}
                    </button>
                  ))}
                </div>
                {modBusy && <p className="text-sm" aria-live="polite">Adjusting…</p>}
                {modError && <p role="alert" className="text-sm font-semibold text-chilli">{modError}</p>}
                {active && (
                  <div className="rounded-2xl border border-leaf bg-leaf-soft p-3" aria-live="polite">
                    <p><b>{MODIFIERS[active.mod as ModifierId]?.label}:</b> {active.summary}</p>
                    {active.notes.map((n, i) => <p key={i} className="text-sm">• {n}</p>)}
                    <button className="btn btn-ghost btn-sm mt-2" onClick={() => f.setActive(null)}>↩ Original</button>
                  </div>
                )}
              </div>
            )}
          </section>

        </div>
      </article>

      <PrintableRecipe recipe={recipe} factor={f.factor} />
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} recipe={recipe} />
      <RenameDialog open={renameOpen} onClose={() => setRenameOpen(false)} id={id} defaultName={recipe.title} />
    </StageFrame>
  );
}

/** The whole recipe on paper (only when printing). */
function PrintableRecipe({ recipe, factor }: { recipe: Recipe; factor: number }) {
  return (
    <section className="hidden print:block" aria-hidden>
      <h2 className="mt-6 text-xl font-bold">Ingredients</h2>
      <ul>
        {recipe.ingredients.filter((i) => !i.removed).map((i) => (
          <li key={i.id}>{i.nameEn}{i.name !== i.nameEn ? ` (${i.name})` : ""} — <Qty ing={i} factor={factor} /></li>
        ))}
      </ul>
      <h2 className="mt-4 text-xl font-bold">Steps</h2>
      <ol className="list-decimal pl-6">
        {recipe.steps.map((s) => <li key={s.idx}>{annotateTemperatures(s.text)}</li>)}
      </ol>
      <p className="mt-4 text-sm">Recipe by {recipe.creator.name}{recipe.sourceUrl ? ` · ${recipe.sourceUrl}` : ""} · Grandma&rsquo;s Kitchen</p>
    </section>
  );
}

