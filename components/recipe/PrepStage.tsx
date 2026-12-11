"use client";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { derivePrep, prepTaskFor } from "@/lib/recipe/prep";
import { chime } from "@/lib/client/speech";
import { annotateTemperatures } from "@/lib/units";
import { formatTimestamp, youtubeAt } from "@/lib/youtube";
import { Nex, NexSays } from "@/components/ui/Nex";
import { Dialog } from "@/components/ui/Dialog";
import { fmt, remaining, useTimers } from "@/components/cook/useTimers";
import { Qty } from "./Qty";
import { PhotoCueImg } from "@/components/cook/PhotoCue";
import { chopPhotoCue, prepPhotoCue } from "@/lib/cueMatch";
import { RecipeGate, StageFooter, StageFrame } from "./Stage";
import { useRecipeFlow, type RecipeFlow } from "./useRecipeFlow";
import { servingsCommand } from "./voiceActions";
import { COMMON_ACTIONS, screenFor } from "@/lib/client/screenContext";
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
      voice={{
        // Short on arrival (the tasks are on screen); "what do I need?" or "repeat" reads what's left.
        text: tasks.length
          ? `${tasks.length} thing${tasks.length === 1 ? "" : "s"} to get ready before the flame goes on. Ask me "what's left?" to hear them.`
          : "Nothing to prepare. Say next to start cooking.",
        next: { href: `/r/${id}/cook?go=1`, stage: "cook" },
        back: { href: `/r/${id}/ingredients`, stage: "ingredients" },
        stage: "prep",
        recipe,
        items: tasks.map((t) => `${t.title}${t.items.length ? `: ${t.items.map((i) => i.text).join(", ")}` : ""}`),
        screen: screenFor(recipe, {
          stage: "prep",
          factor,
          measure: prefs.measure,
          servings: f.servings,
          version: f.active?.summary ?? null,
          actions: [
            `Mark each task done: ${tasks.map((t) => t.title.replace(/[.,]$/, "")).join("; ") || "none"}`,
            ...(tasks.some((t) => t.timerSec) ? ["Start the timer for the start-ahead task"] : []),
            "Read all the steps first",
            "Start cooking (Cook page)",
            ...COMMON_ACTIONS,
          ],
          state: [`${done} of ${tasks.length} tasks done`, `still to do: ${tasks.filter((t) => !prepDone.has(t.id)).map((t) => t.title.replace(/[.,]$/, "")).join("; ") || "nothing"}`],
        }),
        onCommand: (c, say) => {
          if (c.type === "ingredients") {
            const left = tasks.filter((t) => !prepDone.has(t.id));
            say(left.length ? left.map((t) => `${t.title.replace(/[.,]$/, "")}${t.items.length ? `: ${t.items.map((i) => i.text.replace(" — ", ", ")).join("; ")}` : ""}.`).join(" ") : "All prepared. Say next to start cooking.");
            return true;
          }
          if (c.type === "check" || c.type === "uncheck") {
            // Every task named ("chopped and the spices"), matched by what the task is about.
            const hits = [...new Set([c.query, ...(c.more ?? [])].map((q) => prepTaskFor(q, tasks)).filter((t): t is NonNullable<typeof t> => Boolean(t)))];
            if (!hits.length) return "unresolved"; // the AI gets a look; if it can't place it either, nex asks again
            const want = c.type === "check";
            const next = new Set(prepDone);
            for (const t of hits) {
              if (want) next.add(t.id);
              else next.delete(t.id);
            }
            f.setPrepDone([...next]);
            const left = tasks.filter((x) => !next.has(x.id));
            const names = hits.map((t) => t.title.replace(/[.,]$/, "")).join(" and ");
            say(want ? (left.length ? `Done: ${names}. Still to do: ${left.map((t) => t.title.replace(/[.,]$/, "")).join("; ")}.` : "All prepared. Say next to start cooking.") : `Okay, ${names} isn't done.`);
            return true;
          }
          if (c.type === "checkAll") {
            // "Everything (else) is ready": all tasks, except the ones they said aren't (one update, not one per task).
            const skip = new Set((c.except ?? []).map((q) => prepTaskFor(q, tasks)?.id).filter(Boolean));
            const done = tasks.filter((t) => !skip.has(t.id)).map((t) => t.id);
            f.setPrepDone([...new Set([...prepDone, ...done])]);
            const left = tasks.filter((t) => skip.has(t.id) && !prepDone.has(t.id));
            say(left.length ? `Ticked the rest. Still to do: ${left.map((t) => t.title.replace(/[.,]$/, "")).join("; ")}.` : "All prepared. Say next to start cooking.");
            return true;
          }
          if (c.type === "timerStart") {
            const t = tasks.find((x) => x.timerSec);
            if (t) {
              timers.start(t.id, t.timerSec! * 1000, 0);
              say(`Timer started for ${fmt(t.timerSec! * 1000)}.`);
            } else say("There's nothing to time here.");
            return true;
          }
          return servingsCommand(c, f, say);
        },
      }}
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
      <section aria-labelledby="prep-title" className="flex flex-col gap-4 lg:h-full">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <Nex
              mood={tasks.length && done === tasks.length ? "cheer" : timers.timers.some((t) => t.endsAt && !t.done) ? "waiting" : tasks.some((t) => t.kind === "chop") ? "chopping" : "checklist"}
              seed={done}
              size={56}
            />
            <div>
            <h1 id="prep-title" className="font-display text-2xl font-bold lg:text-3xl">Before the flame goes on</h1>
            <p className="text-muted">{tasks.length ? (done === tasks.length ? "All done — you're ready to cook!" : "Do these first — then cooking is calm.") : "Nothing to prepare. You're ready!"}</p>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => setReadAhead(true)}>📖 Read all {recipe.steps.length} steps first</button>
        </div>

        <div className="lg:relative lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          {tasks.length === 0 ? (
            <NexSays mood="ready" size={64}>All set — let&rsquo;s cook!</NexSays>
          ) : (
            <ol className={clsx("grid gap-3 md:grid-cols-2", tasks.length <= 4 ? "xl:grid-cols-4" : "xl:grid-cols-3")} data-tour="prep-tasks">
              {tasks.map((t) => {
                const isDone = prepDone.has(t.id);
                const timer = timers.timers.find((x) => x.label === t.id);
                const photo = prepPhotoCue(t);
                return (
                  <li key={t.id} className={clsx("card flex flex-col gap-2 p-4 transition-opacity", isDone && "opacity-60")}>
                    <div className="flex items-start gap-2.5">
                      {photo ? (
                        <PhotoCueImg cue={photo} width={56} caption={false} className="shrink-0" />
                      ) : (
                        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft text-xl">{t.icon}</span>
                      )}
                      <h2 className={clsx("flex-1 pt-1 font-bold leading-snug", isDone && "line-through")}>{t.title}</h2>
                      <button
                        className={clsx("grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 text-lg font-bold", isDone ? "border-leaf bg-leaf text-white" : "border-border bg-surface text-muted hover:border-leaf")}
                        aria-pressed={isDone}
                        aria-label={`${t.title}: ${isDone ? "done" : "mark done"}`}
                        onClick={() => f.togglePrep(t.id)}
                      >
                        ✓
                      </button>
                    </div>
                    {t.items.length > 0 && (
                      <ul className={clsx("space-y-0.5 pl-12", t.kind === "arrange" && "list-decimal pl-[3.75rem]")}>
                        {t.items.map((it, n) => {
                          const ing: Ingredient | undefined = it.ingredientId ? byId.get(it.ingredientId) : undefined;
                          const cut = t.kind === "chop" ? chopPhotoCue(it.text) : null;
                          return (
                            <li key={n} className={clsx(cut && "flex items-center gap-2 py-0.5")}>
                              {cut && <PhotoCueImg cue={cut} width={44} caption={false} className="shrink-0" />}
                              {it.text}
                              {ing && (t.kind === "measure" || t.kind === "arrange") && <> · <Qty ing={ing} factor={factor} system={prefs.measure} /></>}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {t.timerSec ? (
                      <div className="pl-12">
                        {timer ? (
                          <span className="chip font-mono text-base tabular-nums" role="timer">⏱ {timer.done ? "Done!" : fmt(remaining(timer, timers.now))}</span>
                        ) : (
                          <button className="btn btn-primary btn-sm" onClick={() => timers.start(t.id, t.timerSec! * 1000, 0)}>⏱ Start {fmt(t.timerSec * 1000)} timer</button>
                        )}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}

        </div>
      </section>
      <Dialog open={readAhead} onClose={() => setReadAhead(false)} title="All the steps" wide>
        <div className="space-y-3">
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
      </Dialog>
    </StageFrame>
  );
}
