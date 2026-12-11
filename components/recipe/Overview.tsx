"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { useHydrated } from "@/lib/client/useHydrated";
import { resumeHref, useLibrary } from "@/lib/client/library";
import { streamExtract } from "@/lib/client/extract";
import { isDemoMode, simulateExtract } from "@/lib/client/demo";
import { confidenceLabel } from "@/lib/recipe/confidence";
import { formatQty, annotateTemperatures } from "@/lib/units";
import { MODIFIERS, type ModifierId } from "@/lib/ai/prompts/modifier";
import { COMMON_ACTIONS, screenFor } from "@/lib/client/screenContext";
import { Nex, type NexMood } from "@/components/ui/Nex";
import { Qty } from "./Qty";
import { VideoEmbed } from "./VideoEmbed";
import { ShareMenu } from "./ShareMenu";
import { ApplianceTag, HealthPartnerCard } from "@/components/plans/Placements";
import { HEALTH_MODES } from "@/lib/sponsors";
import { FeedbackDialog } from "./FeedbackDialog";
import { NotesList, RenameDialog, TimeToTable } from "./parts";
import { RecipeGate, StageFooter, StageFrame } from "./Stage";
import { useRecipeFlow, type RecipeFlow } from "./useRecipeFlow";
import { servingsCommand } from "./voiceActions";
import { speak } from "@/lib/client/speech";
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
  const [modBusy, setModBusy] = useState<ModifierId | null>(null);
  const selected = (active?.mod ? active.mod.split("+").filter((m) => m in MODIFIERS) : []) as ModifierId[];
  const healthMode = selected.some((m) => (HEALTH_MODES as readonly string[]).includes(m));
  const custom = active?.custom ?? null; // the cook's own wish ("no tomatoes", "kid-friendly")
  const [customOpen, setCustomOpen] = useState(false);
  const [moreMods, setMoreMods] = useState(false); // only 5 chips until asked
  const [customDraft, setCustomDraft] = useState("");
  const [modError, setModError] = useState<string | null>(null);
  const [modLog, setModLog] = useState<string[]>([]); // what's happening right now, line by line
  const modRun = useRef(0); // so an old run's "clear the lines" never wipes a newer run's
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
  // nex reacts to what's happening on this screen.
  const headerMood: NexMood = modBusy
    ? "thinking"
    : modError
      ? "unsure"
      : active
        ? selected.includes("restaurant") ? "cool" : selected.includes("less_spicy") ? "spicy" : selected.includes("abroad") ? "tip" : "ok"
        : unsure
          ? "unsure"
          : "explaining";
  const resuming = progress && (progress.stepIdx > 0 || (progress.stage && progress.stage !== "overview"));

  /** Versions stack: tapping a chip adds it to (or removes it from) the set, and the set is made in one go. */
  function applyMod(m: ModifierId, on?: boolean) {
    const want = on ?? !selected.includes(m);
    return applyVersion(want ? [...new Set([...selected, m])] : selected.filter((x) => x !== m), custom, m);
  }

  /** Makes the version: the chosen chips plus the cook's own wish, in one request (ingredients and steps change). */
  async function applyVersion(next: ModifierId[], nextCustom: string | null, busy: ModifierId | "custom") {
    const wish = nextCustom?.trim() || null;
    if (!next.length && !wish) return f.setActive(null);
    if (next.length === selected.length && next.every((x) => selected.includes(x)) && wish === custom) return;
    setModBusy(busy as ModifierId);
    setModError(null);
    setModLog([]);
    const run = ++modRun.current;
    let changed = false;
    // Say it out loud too: this takes a few seconds and the cook may not be looking.
    const label = [...next.map((m) => MODIFIERS[m].label.toLowerCase()), ...(wish ? [wish] : [])].join(" and ");
    const talk = (t: string) => f.prefs.voiceOn && speak(t, f.prefs.language === "en" ? "en" : "hinglish");
    talk(`Give me a few seconds. I'm making it ${label}.`);
    try {
      const r = await fetch("/api/modify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipeId: id, recipe: original, modifiers: next, custom: wish, stream: true }) });
      if (!r.body) throw new Error("error");
      // Live lines from the server ({type:"progress"}…, then "done" or "error"), shown as they arrive.
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let j: Record<string, unknown> | null = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const ev = JSON.parse(line) as Record<string, unknown>;
          if (ev.type === "progress") setModLog((l) => [...l.filter((x) => !x.startsWith("Still working")), String(ev.message)]);
          else j = ev;
        }
      }
      if (!j || j.type === "error") throw new Error(typeof j?.error === "string" ? j.error : "error");
      if (!j.possible) {
        setModError((j.summary as string) || "This dish can't honestly be changed that way.");
        talk("Sorry, I can't honestly change this dish that way.");
      } else {
        f.setActive({ recipe: j.recipe as Recipe, mod: [...next, ...(wish ? ["custom"] : [])].join("+"), summary: j.summary as string, notes: (j.notes ?? []) as string[], custom: wish });
        talk(`Done. ${String(j.summary ?? "").split(/(?<=[.!?])\s/)[0]}`);
        changed = true;
      }
    } catch (e) {
      setModError(e instanceof Error && e.message !== "error" ? e.message : "Couldn't change it right now. Try again in a moment.");
    } finally {
      setModBusy(null);
      // Leave "what changed" on screen for a few seconds after it's done.
      if (changed) setTimeout(() => run === modRun.current && setModLog([]), 5000);
      else setModLog([]);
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

  const confidence = (
    <div className={clsx("rounded-xl px-3 py-2", unsure ? "border border-chilli bg-chilli-soft" : "text-sm")}>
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
  );
  return (
    <StageFrame
      id={id}
      current="overview"
      onGo={f.markStage}
      voice={{
        text: overviewSpeech(recipe, f.servings),
        next: { href: `/r/${id}/ingredients`, stage: "ingredients" },
        stage: "overview",
        recipe,
        items: MOD_ORDER.map((m) => MODIFIERS[m].label),
        screen: screenFor(recipe, {
          stage: "overview",
          factor: f.factor,
          measure: f.prefs.measure,
          servings: f.servings,
          version: selected.map((m) => MODIFIERS[m]?.label).join(" + ") || null,
          actions: [
            `"Make it my way" version chips (pick any, tap again to remove): ${MOD_ORDER.map((m) => MODIFIERS[m].label).join(", ")}; "Original" undoes them`,
            `"Something else?" — the cook's own wish for anything without a chip (no tomatoes, kid-friendly, more gravy, add paneer)${custom ? `; current wish: "${custom}"` : ""}`,
            "Serves − / + (servings), or ×½ / ×2 when servings aren't known",
            "Gather ingredients (next page)",
            ...COMMON_ACTIONS,
          ],
        }),
        onCommand: (c, say) => {
          if (c.type === "modifier") {
            // All the versions asked for at once, plus any wish without a chip ("and no tomatoes").
            const asked = [c.id, ...(c.more ?? [])].filter((x): x is ModifierId => Boolean(x && x in MODIFIERS));
            const add = asked.filter((m) => !selected.includes(m));
            const wish = c.custom ? (custom ? `${custom}; ${c.custom}` : c.custom) : custom;
            if (!add.length && wish === custom) {
              say(asked.length ? `${asked.map((m) => MODIFIERS[m].label).join(", ")} ${asked.length > 1 ? "are" : "is"} already on.` : "That's already in.");
              return true;
            }
            const names = [...add.map((m) => MODIFIERS[m].label.toLowerCase()), ...(c.custom ? [c.custom] : [])];
            say(`Okay — ${names.join(", ").replace(/, ([^,]*)$/, " and $1")}${selected.length || custom ? ", on top of the rest" : ""}. One moment.`);
            void applyVersion([...selected, ...add], wish, add[0] ?? "custom");
            return true;
          }
          if (c.type === "modifierOff") {
            f.setActive(null);
            say("Back to the original recipe.");
            return true;
          }
          return servingsCommand(c, f, say);
        },
      }}
      footer={<StageFooter next={{ href: `/r/${id}/ingredients`, label: "Gather ingredients", tour: "next-stage" }} onNext={() => f.markStage("ingredients")} hint={`${recipe.ingredients.filter((i) => !i.removed).length} ingredients · ${recipe.steps.length} steps`} />}
    >
      <article
        aria-labelledby="recipe-title"
        className="grid w-full gap-6 lg:h-full lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-center lg:gap-12"
      >
        {/* Left: nex (or the video), what we're making, and the quick actions. */}
        <div className="space-y-4">
          {resuming && (
            <div className="card flex flex-wrap items-center gap-3 border-haldi bg-haldi-soft px-4 py-2.5">
              <p className="flex-1 font-semibold">Welcome back! Pick up where you left off?</p>
              <Link className="btn btn-primary btn-sm" href={resumeHref(id, progress)}>Continue</Link>
            </div>
          )}
          {recipe.videoId ? (
            <VideoEmbed videoId={recipe.videoId} title={recipe.title} thumbnailUrl={recipe.thumbnailUrl} />
          ) : (
            <Nex mood={headerMood} seed={id} size={176} className="mx-auto hidden lg:block" />
          )}
          <header className="flex items-start gap-3 lg:block lg:text-center">
            <Nex mood={headerMood} seed={id} size={64} className={clsx("mt-1", recipe.videoId ? "lg:hidden" : "lg:hidden")} />
            <div className="min-w-0 flex-1">
              <h1 id="recipe-title" className="font-display text-2xl font-extrabold leading-tight lg:text-4xl">{f.saved?.customName ?? recipe.title}</h1>
              <p className="text-muted">
                {(recipe.titleHi || f.saved?.customName) && (
                  <span lang={recipe.titleHi && !f.saved?.customName ? "hi" : undefined}>{f.saved?.customName ? recipe.title : recipe.titleHi} · </span>
                )}
                by{" "}
                {recipe.creator.channelUrl ? (
                  <a className="font-semibold text-foreground underline" href={recipe.creator.channelUrl} target="_blank" rel="noopener">{recipe.creator.name}</a>
                ) : (
                  <b className="text-foreground">{recipe.creator.name}</b>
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
              {recipe.summary && <p className="mt-1 font-display text-lg italic leading-snug">&ldquo;{recipe.summary}&rdquo;</p>}
            </div>
          </header>
          <div className="flex flex-wrap items-center gap-2 print:hidden lg:justify-center" aria-label="More actions">
            <button className="btn btn-ghost btn-sm" onClick={() => (isSaved ? lib.save(id, false) : setRenameOpen(true))}>{isSaved ? "★ Saved" : "☆ Save"}</button>
            <ShareMenu recipe={recipe} factor={f.factor} />
            <Link className="btn btn-ghost btn-sm" href={`/helper/${id}`}>🧑‍🍳 For my cook</Link>
            <details className="relative">
              <summary className="btn btn-ghost btn-sm list-none" aria-label="More">⋯</summary>
              <div className="card absolute bottom-full left-0 z-10 mb-2 flex w-44 flex-col p-2">
                <button className="rounded-lg px-3 py-2 text-left hover:bg-surface-2" onClick={() => setFeedbackOpen(true)}>🚩 Report a problem</button>
                <button className="rounded-lg px-3 py-2 text-left hover:bg-surface-2" onClick={() => window.print()}>🖨 Print</button>
              </div>
            </details>
          </div>
          {/* One sponsored element per screen: the dietitian card wins in a health version. */}
          {!healthMode && <ApplianceTag equipment={recipe.equipment} />}
        </div>

        {/* Right: the details, in one calm column. */}
        <div className="space-y-4">
          <dl className="card flex flex-wrap items-center divide-x divide-border px-2 py-2" data-tour="overview-facts">
            <div className="flex items-center gap-2 px-3 py-1">
              <dt className="text-sm text-muted">⏱<span className="sr-only">Time</span></dt>
              <dd className="flex items-baseline gap-1.5"><TimeToTable t={recipe.timeToTable} /></dd>
            </div>
            <div className="flex items-center gap-2 px-3 py-1" role="group" aria-labelledby="serv-label">
              <dt className="text-sm text-muted" id="serv-label">{original.servings ? "Serves" : "Amount"}</dt>
              <dd className="flex items-center gap-1">
                {original.servings ? (
                  <>
                    <button className="btn btn-ghost btn-sm !min-h-[32px] !px-2.5" onClick={() => f.setServings((f.servings ?? original.servings!) - 1)} aria-label="Fewer servings">−</button>
                    <output className="min-w-[2ch] text-center text-lg font-bold" aria-live="polite">{f.servings}</output>
                    <button className="btn btn-ghost btn-sm !min-h-[32px] !px-2.5" onClick={() => f.setServings((f.servings ?? original.servings!) + 1)} aria-label="More servings">+</button>
                  </>
                ) : (
                  [0.5, 1, 2].map((m) => (
                    <button key={m} className="chip !min-h-[32px] !px-2" aria-pressed={f.mult === m} onClick={() => f.setMult(m)}>×{formatQty(m)}</button>
                  ))
                )}
                {original.servingsSource === "ai_estimated" && <span className="text-xs text-estimate">guess</span>}
              </dd>
            </div>
            <div className="flex items-center gap-2 px-3 py-1">
              <dt className="sr-only">Diet</dt>
              <dd className="font-bold capitalize">🥗 {recipe.dietTags[0] ?? "—"}</dd>
              {recipe.allergens.length > 0 && <dd className="text-sm text-muted">⚠️ {recipe.allergens.join(", ")}</dd>}
            </div>
          </dl>

          {recipe.prepAhead.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl border-2 border-haldi bg-haldi-soft px-3 py-2">
              <span aria-hidden>⏰</span> <span><b>Start ahead:</b> {recipe.prepAhead[0]}</span>
            </p>
          )}

          {unsure && confidence}

          <section aria-labelledby="mod-title" data-tour="modifiers">
            <h2 id="mod-title" className="mb-1.5 font-display text-base font-bold">✨ Make it my way</h2>
            <div className="flex flex-wrap gap-1.5">
              {MOD_ORDER.filter((m, i) => moreMods || i < 5 || selected.includes(m)).map((m) => (
                <button key={m} className="chip !min-h-[32px] !px-3 text-sm" aria-pressed={selected.includes(m)} disabled={Boolean(modBusy)} onClick={() => applyMod(m)}>
                  {modBusy === m ? "…" : MODIFIERS[m].label}
                </button>
              ))}
              {/* The cook's own wish, for anything without a chip. */}
              {custom && !customOpen && (
                <span className="chip !min-h-[32px] !gap-1 !bg-foreground !px-3 text-sm !text-surface">
                  ✎ {custom}
                  <button className="ml-1 font-bold" aria-label={`Remove “${custom}”`} disabled={Boolean(modBusy)} onClick={() => applyVersion(selected, null, "custom")}>
                    ✕
                  </button>
                </span>
              )}
              {!moreMods && MOD_ORDER.length > 5 && (
                <button className="chip !min-h-[32px] !px-3 text-sm text-muted" onClick={() => setMoreMods(true)}>
                  More…
                </button>
              )}
              {customOpen ? (
                <form
                  className="flex min-w-[16rem] flex-1 items-center gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const wish = customDraft.trim();
                    setCustomOpen(false);
                    if (wish) void applyVersion(selected, custom ? `${custom}; ${wish}` : wish, "custom");
                  }}
                >
                  <label htmlFor="custom-wish" className="sr-only">Your own change</label>
                  <input
                    id="custom-wish"
                    autoFocus
                    maxLength={200}
                    value={customDraft}
                    onChange={(e) => setCustomDraft(e.target.value)}
                    placeholder="e.g. no tomatoes, kid-friendly, more gravy"
                    className="!min-h-[32px] flex-1 rounded-full !py-1 text-sm"
                  />
                  <button className="btn btn-primary btn-sm !min-h-[32px]" disabled={!customDraft.trim()}>Make it</button>
                  <button type="button" className="btn btn-ghost btn-sm !min-h-[32px]" onClick={() => setCustomOpen(false)} aria-label="Cancel">✕</button>
                </form>
              ) : (
                <button
                  className="chip !min-h-[32px] !border-dashed !px-3 text-sm"
                  disabled={Boolean(modBusy)}
                  onClick={() => {
                    setCustomDraft("");
                    setCustomOpen(true);
                  }}
                >
                  {modBusy === ("custom" as ModifierId) ? "…" : "✎ Something else?"}
                </button>
              )}
            </div>
            {(modBusy || modLog.length > 0) && (
              <div className="mt-2 rounded-xl border border-border bg-surface/80 px-3 py-2 text-sm" role="status" aria-live="polite">
                <ul className="space-y-0.5">
                  {(modLog.length ? modLog : ["Starting…"]).map((line, i, all) => (
                    <li key={i} className={clsx("flex items-start gap-2", (i < all.length - 1 || !modBusy) && "text-muted")}>
                      {i < all.length - 1 || !modBusy ? (
                        <span aria-hidden className="text-leaf">✓</span>
                      ) : (
                        <span className="thinking-dots mt-1.5" aria-hidden>
                          <i />
                          <i />
                          <i />
                        </span>
                      )}
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {modError && <p role="alert" className="mt-1 text-sm font-semibold text-chilli">{modError}</p>}
            {active && (
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-leaf bg-leaf-soft px-3 py-2 text-sm" aria-live="polite">
                <p className="flex-1"><b>{[...selected.map((m) => MODIFIERS[m]?.label), ...(custom ? [`“${custom}”`] : [])].filter(Boolean).join(" + ")}:</b> {active.summary}{active.notes[0] ? ` ${active.notes[0]}` : ""}</p>
                <button className="btn btn-ghost btn-sm !min-h-[32px]" onClick={() => f.setActive(null)}>↩ Original</button>
              </div>
            )}
            {healthMode && !modBusy && (
              <div className="mt-2">
                <HealthPartnerCard />
              </div>
            )}
          </section>
          {!unsure && confidence}

          {f.prefs.handsFree && (
            <p className="text-sm text-muted">🎙️ Try saying: &ldquo;serves 6&rdquo;, &ldquo;less oil and less spicy&rdquo;, &ldquo;make it without tomatoes&rdquo;, &ldquo;next&rdquo;.</p>
          )}
        </div>
      </article>

      <PrintableRecipe recipe={recipe} factor={f.factor} />
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} recipe={recipe} />
      <RenameDialog open={renameOpen} onClose={() => setRenameOpen(false)} id={id} defaultName={recipe.title} />
    </StageFrame>
  );
}

/** What nex says on the overview (read aloud with 🔊, or automatically in hands-free mode). */
function overviewSpeech(r: Recipe, servings: number | null): string {
  const t = r.timeToTable;
  const mins = (t?.prepMin ?? 0) + (t?.cookMin ?? 0);
  return [
    `${r.title}, by ${r.creator.name}.`,
    r.summary ?? "",
    mins ? `It takes about ${mins} minutes${t?.passiveMin ? `, plus ${t.passiveMin} minutes of waiting` : ""}.` : "",
    servings ? `Enough for ${servings}.` : "",
    r.prepAhead[0] ? `Remember: ${r.prepAhead[0]}` : "",
    "Say next when you're ready to gather the ingredients.",
  ]
    .filter(Boolean)
    .join(" ");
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
      <p className="mt-4 text-sm">Recipe by {recipe.creator.name}{recipe.sourceUrl ? ` · ${recipe.sourceUrl}` : ""} · Cook with nex</p>
    </section>
  );
}

