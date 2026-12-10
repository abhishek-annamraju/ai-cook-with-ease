"use client";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { derivePrep } from "@/lib/recipe/prep";
import { chime } from "@/lib/client/speech";
import { annotateTemperatures } from "@/lib/units";
import { formatTimestamp, youtubeAt } from "@/lib/youtube";
import { DadiSays } from "@/components/ui/Dadi";
import { fmt, remaining, useTimers } from "@/components/cook/useTimers";
import { Qty } from "./Qty";
import { RecipeGate, StageFooter, StageFrame } from "./Stage";
import { useRecipeFlow, type RecipeFlow } from "./useRecipeFlow";
import type { Ingredient, Recipe } from "@/lib/types";

/** Stage 3 — before the flame goes on: start-ahead jobs, chopping, measuring, the tadka line-up. */
export function PrepStage({ id, initial }: { id: string; initial: Recipe | null }) {
  const flow = useRecipeFlow(id, initial);
  return <RecipeGate flow={flow}>{(f) => <PrepBody f={f} />}</RecipeGate>;
}

function PrepBody({ f }: { f: RecipeFlow & { recipe: Recipe; original: Recipe } }) {
  const { id, recipe, prefs, prepDone, factor } = f;
  const tasks = useMemo(() => derivePrep(recipe), [recipe]);
  const byId = useMemo(() => new Map(recipe.ingredients.map((i) => [i.id, i])), [recipe.ingredients]);
  const [readAhead, setReadAhead] = useState(false);
  const timers = useTimers(() => chime());
  const done = tasks.filter((t) => prepDone.has(t.id)).length;

  return (
    <StageFrame
      id={id}
      current="prep"
      onGo={f.markStage}
      footer={
        <StageFooter
          back={{ href: `/r/${id}/ingredients`, label: "Ingredients" }}
          next={{ href: `/r/${id}/cook?go=1`, label: "Start cooking", tour: "start-cooking" }}
          onNext={() => f.markStage("cook")}
          onBack={() => f.markStage("ingredients")}
          hint={tasks.length ? `${done} of ${tasks.length} done` : undefined}
        />
      }
    >
      <section aria-labelledby="prep-title" className="flex flex-col gap-6 lg:h-full">
        <div className="space-y-1">
          <h1 id="prep-title" className="font-display text-3xl font-bold">Before the flame goes on</h1>
          <p className="text-lg text-muted">{tasks.length ? "Do these first — then cooking is calm, beta." : "Nothing to prepare. You're ready!"}</p>
        </div>

        <div className="lg:relative lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          {tasks.length === 0 ? (
            <DadiSays mood="proud" size={64}>All set — let&rsquo;s cook!</DadiSays>
          ) : (
            <ol className="grid gap-4 md:grid-cols-2" data-tour="prep-tasks">
              {tasks.map((t) => {
                const isDone = prepDone.has(t.id);
                const timer = timers.timers.find((x) => x.label === t.id);
                return (
                  <li key={t.id} className={clsx("card space-y-3 p-5 transition-opacity", isDone && "opacity-60")}>
                    <div className="flex items-start gap-3">
                      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary-soft text-2xl">{t.icon}</span>
                      <h2 className={clsx("flex-1 pt-1.5 text-lg font-bold leading-snug", isDone && "line-through")}>{t.title}</h2>
                    </div>
                    {t.items.length > 0 && (
                      <ul className={clsx("space-y-1 pl-14 text-lg", t.kind === "arrange" && "list-decimal pl-[4.25rem]")}>
                        {t.items.map((it, n) => {
                          const ing: Ingredient | undefined = it.ingredientId ? byId.get(it.ingredientId) : undefined;
                          return (
                            <li key={n}>
                              {it.text}
                              {ing && (t.kind === "measure" || t.kind === "arrange") && <> · <Qty ing={ing} factor={factor} system={prefs.measure} /></>}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <div className="flex flex-wrap items-center gap-2 pl-14">
                      {t.timerSec ? (
                        timer ? (
                          <span className="chip font-mono text-base tabular-nums" role="timer">⏱ {timer.done ? "Done!" : fmt(remaining(timer, timers.now))}</span>
                        ) : (
                          <button className="btn btn-ghost btn-sm" onClick={() => timers.start(t.id, t.timerSec! * 1000, 0)}>⏱ Start {fmt(t.timerSec * 1000)}</button>
                        )
                      ) : null}
                      <button className={clsx("btn btn-sm", isDone ? "btn-ghost" : "btn-primary")} aria-pressed={isDone} onClick={() => f.togglePrep(t.id)}>
                        {isDone ? "✓ Done" : "Mark done"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="mt-6">
            <button className="font-semibold text-primary underline" onClick={() => setReadAhead(!readAhead)} aria-expanded={readAhead}>
              📖 {readAhead ? "Hide the steps" : `Read all ${recipe.steps.length} steps first`}
            </button>
            {readAhead && (
              <div className="mt-3 space-y-3">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="!min-h-0 !w-5 h-5" checked={prefs.simpleSteps} onChange={(e) => prefs.set({ simpleSteps: e.target.checked })} />
                  Simple words
                </label>
                <ol className="space-y-2">
                  {recipe.steps.map((s, i) => (
                    <li key={s.idx} className="flex gap-3 text-lg">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-foreground text-sm font-bold text-surface">{i + 1}</span>
                      <span>
                        {annotateTemperatures((prefs.simpleSteps && s.eli5Text) || s.text)}
                        {s.timestampSec != null && recipe.videoId && (
                          <a className="ml-2 text-sm font-semibold text-sky underline" href={youtubeAt(recipe.videoId, s.timestampSec)} target="_blank" rel="noopener">▶ {formatTimestamp(s.timestampSec)}</a>
                        )}
                        {s.confidence < 0.6 && <span className="block text-sm text-estimate">≈ Unsure — check the video</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>
      </section>
    </StageFrame>
  );
}
