"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useHydrated } from "@/lib/client/useHydrated";
import clsx from "clsx";
import { useLibrary } from "@/lib/client/library";
import { usePrefs } from "@/lib/client/prefs";
import { loadActive, saveActive, useRecipe } from "@/lib/client/useRecipe";
import { streamExtract } from "@/lib/client/extract";
import { confidenceLabel } from "@/lib/recipe/confidence";
import { formatQty, scaleFactor, annotateTemperatures, type MeasureSystem } from "@/lib/units";
import { formatTimestamp, youtubeAt } from "@/lib/youtube";
import { MODIFIERS, type ModifierId } from "@/lib/ai/prompts/modifier";
import { Dadi, DadiSays } from "@/components/ui/Dadi";
import { Dialog } from "@/components/ui/Dialog";
import { Qty, SOURCE_LABEL, qtyText } from "./Qty";
import { VideoEmbed, type VideoHandle } from "./VideoEmbed";
import { ShareMenu } from "./ShareMenu";
import { FeedbackDialog } from "./FeedbackDialog";
import type { Ingredient, Recipe } from "@/lib/types";

const MOD_ORDER: ModifierId[] = ["less_oil", "healthier", "less_spicy", "vrat", "ghar_ka", "restaurant", "no_onion_garlic", "jain", "abroad"];

export function RecipeView({ id, initial }: { id: string; initial: Recipe | null }) {
  const { recipe: original, status } = useRecipe(id, initial);
  const prefs = usePrefs();
  const lib = useLibrary();
  const saved = lib.items[id];
  const progress = lib.progress[id];
  const video = useRef<VideoHandle>(null);

  const hydrated = useHydrated();
  const [activeState, setActive] = useState<ReturnType<typeof loadActive> | undefined>(undefined);
  const storedActive = useMemo(() => (hydrated ? loadActive(id) : null), [hydrated, id]);
  const active = activeState === undefined ? storedActive : activeState;
  const [modBusy, setModBusy] = useState<ModifierId | null>(null);
  const [modError, setModError] = useState<string | null>(null);
  const [servingsState, setServings] = useState<number | null>(null);
  const [mult, setMult] = useState(1);
  const [evidence, setEvidence] = useState<Ingredient | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [lowState, setLowConfidence] = useState<boolean | null>(null);
  const storedLow = useMemo(() => {
    if (!hydrated) return false;
    try {
      return Boolean(JSON.parse(sessionStorage.getItem(`gk-last-${id}`) ?? "null")?.lowConfidence);
    } catch {
      return false;
    }
  }, [hydrated, id]);
  const lowConfidence = lowState ?? storedLow;
  const servings = servingsState ?? progress?.servings ?? original?.servings ?? null;

  const recipe = active?.recipe ?? original;
  const factor = original?.servings && servings ? scaleFactor(original.servings, servings) : mult;
  const checked = useMemo(() => new Set(progress?.checked ?? []), [progress?.checked]);

  if (status === "loading" || (!recipe && status !== "missing")) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10" aria-busy="true">
        <DadiSays mood="thinking">Opening my recipe book…</DadiSays>
      </div>
    );
  }
  if (!recipe || !original) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-10">
        <DadiSays mood="concerned">
          <p className="font-bold">I can&rsquo;t find this recipe in my book.</p>
          <p className="text-muted">It may have been removed by the creator, or it was saved on another phone.</p>
        </DadiSays>
        <Link href="/" className="btn btn-primary">Add a recipe</Link>
      </div>
    );
  }

  const conf = recipe.extraction.overallConfidence;
  const level = confidenceLabel(conf);
  const showHonestBanner = lowConfidence || level === "low";
  const sectionsById = new Map(recipe.sections.map((s) => [s.id, s]));
  const estimates = recipe.ingredients.filter((i) => i.source === "ai_estimated" || i.source === "unknown").length;

  async function applyMod(m: ModifierId) {
    if (!original) return;
    if (active?.mod === m) return backToOriginal();
    setModBusy(m);
    setModError(null);
    try {
      const r = await fetch("/api/modify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipeId: id, recipe: original, modifier: m }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "error");
      if (!j.possible) {
        setModError(j.summary || "This dish can't honestly be changed that way.");
      } else {
        const v = { recipe: j.recipe as Recipe, mod: m, summary: j.summary as string, notes: (j.notes ?? []) as string[] };
        setActive(v);
        saveActive(id, v);
        lib.setProgress(id, { modifiers: [m] });
      }
    } catch (e) {
      setModError(e instanceof Error && e.message !== "error" ? e.message : "Couldn't change it right now. Try again in a moment.");
    } finally {
      setModBusy(null);
    }
  }
  function backToOriginal() {
    setActive(null);
    saveActive(id, null);
    lib.setProgress(id, { modifiers: [] });
  }
  function toggleCheck(ingId: string) {
    const next = new Set(checked);
    if (next.has(ingId)) next.delete(ingId);
    else next.add(ingId);
    lib.setProgress(id, { checked: [...next] });
  }
  function setServ(n: number) {
    const v = Math.max(1, Math.min(50, n));
    setServings(v);
    lib.setProgress(id, { servings: v });
  }
  async function retryHarder() {
    if (!original) return;
    setRetrying("Watching it again, more carefully…");
    await streamExtract({ url: original.sourceUrl, retry: true }, (e) => {
      if (e.type === "progress") setRetrying(e.message);
      if (e.type === "done") {
        lib.remember(e.recipe);
        setLowConfidence(e.lowConfidence);
        sessionStorage.setItem(`gk-last-${id}`, JSON.stringify({ lowConfidence: e.lowConfidence }));
        window.location.reload();
      }
      if (e.type === "error") setRetrying(`${e.message} ${e.hint ?? ""}`);
    });
  }

  const name = saved?.customName ?? recipe.title;
  const isSaved = Boolean(saved?.saved);

  return (
    <article className="mx-auto max-w-3xl space-y-5 px-4 pb-32 pt-4" aria-labelledby="recipe-title">
      {/* ---------- header ---------- */}
      <header className="space-y-3">
        {recipe.videoId && <VideoEmbed ref={video} videoId={recipe.videoId} title={recipe.title} thumbnailUrl={recipe.thumbnailUrl} />}
        <div>
          <h1 id="recipe-title" className="font-display text-3xl font-extrabold leading-tight">{name}</h1>
          {(recipe.titleHi || saved?.customName) && (
            <p className="text-lg text-muted" lang={recipe.titleHi ? "hi" : undefined}>{saved?.customName ? recipe.title : recipe.titleHi}</p>
          )}
          <p className="mt-1">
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
                  {recipe.platform === "youtube" ? "Watch on YouTube" : recipe.platform === "instagram" ? "See on Instagram" : "Original recipe"} ↗
                </a>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={clsx("chip", level === "high" ? "!border-leaf text-leaf" : level === "medium" ? "!border-haldi" : "!border-chilli text-chilli")}>
            {level === "high" ? "✓" : level === "medium" ? "≈" : "!"} {Math.round(conf * 100)}% sure
          </span>
          {recipe.dietTags.map((t) => (
            <span key={t} className="chip">{t === "veg" ? "🟢 veg" : t === "non-veg" ? "🔴 non-veg" : t === "egg" ? "🟡 egg" : t}</span>
          ))}
          {recipe.allergens.length > 0 && <span className="chip !border-chilli">⚠️ contains {recipe.allergens.join(", ")}</span>}
        </div>
        {(recipe.dietTags.length > 0 || recipe.allergens.length > 0) && (
          <p className="text-xs text-muted">Diet and allergen labels are worked out from the ingredient list — not medical advice. Check if you have an allergy.</p>
        )}
      </header>

      {/* ---------- honesty ---------- */}
      {(showHonestBanner || recipe.gaps.length > 0 || recipe.extraction.warnings.length > 0) && (
        <section aria-labelledby="honest-title" className={clsx("rounded-2xl border p-4", showHonestBanner ? "border-chilli bg-chilli-soft" : "border-border bg-surface-2")}>
          <div className="flex items-start gap-3">
            <Dadi mood={showHonestBanner ? "concerned" : "thinking"} size={48} />
            <div className="min-w-0">
              <h2 id="honest-title" className="font-bold">{showHonestBanner ? "Here's what I could get — some of it is unclear" : "A few honest notes"}</h2>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[0.95rem]">
                {[...recipe.extraction.warnings, ...recipe.gaps].slice(0, 6).map((w, i) => <li key={i}>{w}</li>)}
              </ul>
              {estimates > 0 && <p className="mt-1 text-sm text-muted">{estimates} amount{estimates > 1 ? "s are" : " is"} my estimate — shown with a dotted line.</p>}
              {recipe.platform === "youtube" && (showHonestBanner || estimates > 2) && (
                <button className="btn btn-ghost btn-sm mt-2" onClick={retryHarder} disabled={Boolean(retrying)}>
                  {retrying ? "Working…" : "🔍 Look again, more carefully"}
                </button>
              )}
              {retrying && <p className="mt-1 text-sm" aria-live="polite">{retrying}</p>}
            </div>
          </div>
        </section>
      )}

      {/* ---------- prep ahead (prominent) ---------- */}
      {recipe.prepAhead.length > 0 && (
        <section className="rounded-2xl border-2 border-haldi bg-haldi-soft p-4" aria-labelledby="prep-title">
          <h2 id="prep-title" className="font-bold">⏰ Start ahead!</h2>
          <ul className="mt-1 list-disc pl-5">{recipe.prepAhead.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </section>
      )}

      {/* ---------- quick facts ---------- */}
      <section className="card grid gap-3 p-4 sm:grid-cols-2" aria-label="Time and servings">
        <div>
          <h2 className="text-sm font-semibold text-muted">Time to table</h2>
          <TimeToTable t={recipe.timeToTable} />
        </div>
        <div>
          <h2 id="serv-label" className="text-sm font-semibold text-muted">{original.servings ? "Servings" : "Make more or less"}</h2>
          <div className="mt-1 flex items-center gap-2" role="group" aria-labelledby="serv-label">
            {original.servings ? (
              <>
                <button className="btn btn-ghost btn-sm !px-4" onClick={() => setServ((servings ?? original.servings!) - 1)} aria-label="Fewer servings">−</button>
                <output className="min-w-[3ch] text-center text-xl font-bold" aria-live="polite">{servings}</output>
                <button className="btn btn-ghost btn-sm !px-4" onClick={() => setServ((servings ?? original.servings!) + 1)} aria-label="More servings">+</button>
                {original.servingsSource === "ai_estimated" && <span className="text-sm text-estimate">(estimate)</span>}
              </>
            ) : (
              [0.5, 1, 2, 3].map((m) => (
                <button key={m} className="chip" aria-pressed={mult === m} onClick={() => setMult(m)}>×{formatQty(m)}</button>
              ))
            )}
          </div>
        </div>
        {recipe.equipment.length > 0 && (
          <p className="text-sm sm:col-span-2"><span className="font-semibold">You&rsquo;ll need:</span> {recipe.equipment.join(", ")}</p>
        )}
      </section>

      {/* ---------- modifiers ---------- */}
      <section aria-labelledby="mod-title" className="space-y-2">
        <h2 id="mod-title" className="font-display text-xl font-bold">Make it my way</h2>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar">
          {MOD_ORDER.map((m) => (
            <button key={m} className="chip whitespace-nowrap" aria-pressed={active?.mod === m} disabled={Boolean(modBusy)} onClick={() => applyMod(m)}>
              {modBusy === m ? "…" : MODIFIERS[m].label}
            </button>
          ))}
        </div>
        {modBusy && <p className="text-sm" aria-live="polite">Dadi is adjusting the recipe…</p>}
        {modError && <p role="alert" className="text-sm font-semibold text-chilli">{modError}</p>}
        {active && (
          <div className="rounded-2xl border border-leaf bg-leaf-soft p-3" aria-live="polite">
            <p><b>{MODIFIERS[active.mod as ModifierId]?.label}:</b> {active.summary}</p>
            {active.notes.map((n, i) => <p key={i} className="text-sm">• {n}</p>)}
            <button className="btn btn-ghost btn-sm mt-2" onClick={backToOriginal}>↩ Back to original</button>
          </div>
        )}
      </section>

      {/* ---------- ingredients ---------- */}
      <section aria-labelledby="ing-title" className="card p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 id="ing-title" className="font-display text-xl font-bold">Ingredients <span className="text-base font-normal text-muted">— tick as you gather</span></h2>
          <div role="group" aria-label="Units" className="flex gap-1">
            {(["indian", "metric", "us"] as MeasureSystem[]).map((m) => (
              <button key={m} className="chip !min-h-[36px] !px-2.5 text-sm" aria-pressed={prefs.measure === m} onClick={() => prefs.set({ measure: m })}>
                {m === "indian" ? "Katori" : m === "metric" ? "Grams" : "Cups"}
              </button>
            ))}
          </div>
        </div>
        <SourceLegend />
        <ul className="mt-2 divide-y divide-border">
          {recipe.ingredients.map((ing, i) => {
            const prevSection = i > 0 ? recipe.ingredients[i - 1].section : undefined;
            const sec = ing.section && ing.section !== prevSection ? sectionsById.get(ing.section) : null;
            return (
              <li key={ing.id} className="py-1">
                {sec && <p className="mt-2 text-sm font-bold uppercase tracking-wide text-muted">{sec.title}</p>}
                <div className="flex items-center gap-3">
                  <label className="flex min-h-[48px] flex-1 cursor-pointer items-center gap-3">
                    <input type="checkbox" className="!min-h-0 !w-6 h-6 shrink-0 accent-[var(--leaf)]" checked={checked.has(ing.id)} onChange={() => toggleCheck(ing.id)} />
                    <span aria-hidden className="w-6 text-center text-xl">{ing.icon ?? "•"}</span>
                    <span className={clsx("min-w-0", checked.has(ing.id) && "text-muted line-through")}>
                      <span className="font-semibold">{ing.nameEn}</span>
                      {ing.name.toLowerCase() !== ing.nameEn.toLowerCase() && <span className="text-muted"> ({ing.name})</span>}
                      {ing.nameHi && <span className="text-muted" lang="hi"> · {ing.nameHi}</span>}
                      {ing.prep && <span className="block text-sm text-muted">{ing.prep}</span>}
                      {ing.modifiedBy && <span className="block text-sm text-leaf">changed: {ing.note}</span>}
                    </span>
                  </label>
                  <button className="min-h-[44px] shrink-0 rounded-lg px-2 text-right hover:bg-surface-2" onClick={() => setEvidence(ing)} aria-label={`${ing.nameEn}: ${qtyText(ing, factor, prefs.measure)}. ${SOURCE_LABEL[ing.source].label}. Show where this came from.`}>
                    <Qty ing={ing} factor={factor} system={prefs.measure} />
                    {ing.optional && <span className="block text-xs text-muted">optional</span>}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ---------- tadka ---------- */}
      {recipe.tadka && recipe.tadka.length > 1 && (
        <section aria-labelledby="tadka-title" className="card p-4">
          <h2 id="tadka-title" className="font-display text-xl font-bold">🔥 Tadka order</h2>
          <p className="text-sm text-muted">Keep these next to the stove, in this order. Hot oil waits for no one!</p>
          <ol className="mt-2 grid gap-2 sm:grid-cols-2">
            {recipe.tadka.map((t, i) => (
              <li key={i} className="rounded-xl border border-border bg-surface-2 px-3 py-2">
                <b>{i + 1}. {t.name}</b>
                <span className="block text-sm text-muted">{t.cue}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* ---------- steps ---------- */}
      <section aria-labelledby="steps-title">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 id="steps-title" className="font-display text-xl font-bold">Steps</h2>
          <label className="flex min-h-[44px] items-center gap-2 text-sm">
            <input type="checkbox" className="!min-h-0 !w-5 h-5" checked={prefs.simpleSteps} onChange={(e) => prefs.set({ simpleSteps: e.target.checked })} />
            Simple words
          </label>
        </div>
        <ol className="space-y-3">
          {recipe.steps.map((s, i) => {
            const prev = i > 0 ? recipe.steps[i - 1].sectionId : undefined;
            const sec = s.sectionId && s.sectionId !== prev ? sectionsById.get(s.sectionId) : null;
            const ings = s.ingredientIds.map((x) => recipe.ingredients.find((ii) => ii.id === x)).filter(Boolean) as Ingredient[];
            return (
              <li key={s.idx}>
                {sec && <h3 className="mb-1 mt-4 font-bold uppercase tracking-wide text-muted">{sec.title}</h3>}
                <div className="card flex gap-3 p-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-foreground font-bold text-surface">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[1.05rem] leading-snug">{annotateTemperatures((prefs.simpleSteps && s.eli5Text) || s.text)}</p>
                    {ings.length > 0 && (
                      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                        {ings.map((ii) => (
                          <span key={ii.id}>{ii.nameEn} <Qty ing={ii} factor={factor} system={prefs.measure} /></span>
                        ))}
                      </p>
                    )}
                    <p className="mt-1 flex flex-wrap gap-2 text-sm text-muted">
                      {s.whistles ? <span>🔔 {s.whistles} whistle{s.whistles > 1 ? "s" : ""}</span> : null}
                      {s.timerSec ? <span>⏱ {Math.round(s.timerSec / 60)} min</span> : null}
                      {s.flame ? <span>🔥 {s.flame} flame</span> : null}
                      {s.doneness ? <span>👀 {s.doneness}</span> : null}
                      {s.modifiedBy && <span className="text-leaf">changed for {MODIFIERS[s.modifiedBy as ModifierId]?.label}</span>}
                    </p>
                    {s.timestampSec != null && recipe.videoId && (
                      <button className="mt-1 text-sm font-semibold text-sky underline" onClick={() => video.current?.playAt(s.timestampSec)}>
                        ▶ Watch this at {formatTimestamp(s.timestampSec)}
                      </button>
                    )}
                    {s.confidence < 0.6 && <p className="mt-1 text-sm text-estimate">≈ I&rsquo;m not fully sure about this step — check the video.</p>}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* ---------- secondary actions ---------- */}
      <section className="flex flex-wrap gap-2" aria-label="More actions">
        <button className="btn btn-ghost btn-sm" onClick={() => (isSaved ? lib.save(id, false) : setRenameOpen(true))}>{isSaved ? "★ Saved" : "☆ Save"}</button>
        <ShareMenu recipe={recipe} factor={factor} />
        <Link className="btn btn-ghost btn-sm" href={`/helper/${id}`}>🧑‍🍳 Cook for my cook</Link>
        <button className="btn btn-ghost btn-sm" onClick={() => setFeedbackOpen(true)}>🚩 Something&rsquo;s wrong</button>
        <button className="btn btn-ghost btn-sm" onClick={() => window.print()}>🖨 Print / PDF</button>
      </section>
      <p className="text-xs text-muted">
        Made with {recipe.extraction.model || "AI"} · cost ${recipe.extraction.costUsd.toFixed(4)} · {recipe.extraction.pipeline.join(" → ")}
        {recipe.corrections ? ` · corrected by cooks ${recipe.corrections}×` : ""}
      </p>

      {/* ---------- primary action ---------- */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 p-3 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <p className="hidden flex-1 text-sm text-muted sm:block">{checked.size}/{recipe.ingredients.length} ingredients ready</p>
          <Link href={`/r/${id}/cook`} className="btn btn-primary flex-1 text-lg sm:flex-none sm:px-10">
            {progress?.stepIdx ? `Continue cooking (step ${progress.stepIdx + 1})` : "Start cooking"} →
          </Link>
        </div>
      </div>

      <EvidenceDialog ing={evidence} recipe={recipe} onClose={() => setEvidence(null)} onPlay={(t) => { setEvidence(null); video.current?.playAt(t); }} />
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} recipe={recipe} />
      <RenameDialog open={renameOpen} onClose={() => setRenameOpen(false)} id={id} defaultName={recipe.title} />
    </article>
  );
}

function TimeToTable({ t }: { t: Recipe["timeToTable"] }) {
  const active = (t?.prepMin ?? 0) + (t?.cookMin ?? 0);
  if (!t || (!active && !t.passiveMin)) return <p className="text-muted">Not mentioned</p>;
  const est = t.source === "ai_estimated";
  return (
    <>
      <p className={clsx("text-lg font-bold", est && "q-estimate inline-block")}>
        {active ? `${est ? "≈ " : ""}${active} min` : "Cooking time not stated"}
        {t.passiveMin ? <span className="font-normal text-muted">{active ? " + " : " · "}{t.passiveMin} min waiting</span> : null}
        {est && <span className="sr-only"> (estimate)</span>}
      </p>
      {active > 0 && <p className="text-sm text-muted">Prep {t.prepMin ?? "?"} · Cook {t.cookMin ?? "?"} min{est ? " · my estimate" : ""}</p>}
    </>
  );
}

function SourceLegend() {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted underline">What do the lines under amounts mean?</summary>
      <ul className="mt-2 space-y-1">
        <li><span className="q-creator font-bold">✓ 1 cup</span> — the creator said it or showed it</li>
        <li><span className="q-estimate font-bold">≈ 1–2 tbsp</span> — a &lsquo;by eye&rsquo; measure or Dadi&rsquo;s estimate</li>
        <li><span className="q-unknown font-bold">? amount?</span> — not stated anywhere</li>
        <li>Tap any amount to see where it came from.</li>
      </ul>
    </details>
  );
}

function EvidenceDialog({ ing, recipe, onClose, onPlay }: { ing: Ingredient | null; recipe: Recipe; onClose: () => void; onPlay: (t: number) => void }) {
  const s = ing ? SOURCE_LABEL[ing.source] : null;
  return (
    <Dialog open={Boolean(ing)} onClose={onClose} title={ing ? `${ing.nameEn}` : "Evidence"}>
      {ing && s && (
        <div className="space-y-3">
          <p className="text-lg"><Qty ing={ing} /> — <span className="font-semibold">{s.label}.</span></p>
          {ing.qtyRaw || ing.unitRaw ? <p>Heard/seen as: <q className="font-semibold">{[ing.qtyRaw, ing.unitRaw].filter(Boolean).join(" ")}</q></p> : null}
          {ing.evidence?.snippet && <blockquote className="rounded-xl border-l-4 border-haldi bg-surface-2 px-3 py-2 italic">&ldquo;{ing.evidence.snippet}&rdquo;</blockquote>}
          {ing.note && <p className="text-sm text-muted">{ing.note}</p>}
          {ing.grams != null && ing.unit !== "g" && <p className="text-sm text-muted">≈ {Math.round(ing.grams)} g</p>}
          <p className="text-sm text-muted">Confidence {Math.round(ing.confidence * 100)}%</p>
          {ing.evidence?.timestampSec != null && recipe.videoId && (
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary btn-sm" onClick={() => onPlay(ing.evidence!.timestampSec!)}>▶ Play at {formatTimestamp(ing.evidence.timestampSec)}</button>
              <a className="btn btn-ghost btn-sm" href={youtubeAt(recipe.videoId, ing.evidence.timestampSec)} target="_blank" rel="noopener">Open on YouTube ↗</a>
            </div>
          )}
          <CorrectionForm key={ing.id} ing={ing} recipeId={recipe.id} />
        </div>
      )}
    </Dialog>
  );
}

function CorrectionForm({ ing, recipeId }: { ing: Ingredient; recipeId: string }) {
  const [qty, setQty] = useState(ing.qtyRaw ?? "");
  const [unit, setUnit] = useState(ing.unitRaw ?? "");
  const [sent, setSent] = useState<string | null>(null);
  async function correct(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipeId, kind: "correction", correction: { ingredientId: ing.id, qtyRaw: qty, unitRaw: unit } }) });
    const j = await r.json().catch(() => ({}));
    setSent(r.ok ? (j.promoted ? "Thank you! Enough cooks agreed — the recipe is updated for everyone." : `Thank you! ${j.votes ?? 1} of ${j.needed ?? 3} cooks have suggested this.`) : "Couldn't send — try again later.");
  }
  return (
          <form onSubmit={correct} className="rounded-xl border border-border p-3">
            <p className="mb-2 font-semibold">Is this wrong? Tell me what the video says:</p>
            <div className="flex gap-2">
              <label className="sr-only" htmlFor="cq">Amount</label>
              <input id="cq" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="1½" className="!w-24" />
              <label className="sr-only" htmlFor="cu">Unit</label>
              <input id="cu" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="katori / tbsp / g" />
              <button className="btn btn-ghost btn-sm shrink-0" disabled={!qty && !unit}>Send</button>
            </div>
            {sent && <p className="mt-2 text-sm" role="status">{sent}</p>}
          </form>
  );
}

function RenameDialog({ open, onClose, id, defaultName }: { open: boolean; onClose: () => void; id: string; defaultName: string }) {
  const lib = useLibrary();
  const [name, setName] = useState("");
  return (
    <Dialog open={open} onClose={onClose} title="Save to my recipes">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          lib.save(id, true);
          if (name.trim()) lib.rename(id, name);
          onClose();
        }}
        className="space-y-3"
      >
        <label htmlFor="rn" className="block font-semibold">What do you call it at home? <span className="font-normal text-muted">(optional)</span></label>
        <input id="rn" value={name} onChange={(e) => setName(e.target.value)} placeholder={`e.g. "Sunday dal", "Maa wala rajma" — or keep "${defaultName}"`} autoFocus />
        <p className="text-sm text-muted">You can find it later by this name, an ingredient, or a mood.</p>
        <button className="btn btn-primary w-full">Save</button>
      </form>
    </Dialog>
  );
}
