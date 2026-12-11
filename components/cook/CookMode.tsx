"use client";
import { scrollPage } from "@/lib/client/scrollPage";
import { IngIcon } from "@/components/ui/IngIcon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LangToggle } from "@/components/ui/LangToggle";
import { thinkingCue } from "@/lib/client/speech";
import { MicPicker } from "@/components/ui/MicPicker";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { useHydrated } from "@/lib/client/useHydrated";
import { useLibrary } from "@/lib/client/library";
import { usePrefs } from "@/lib/client/prefs";
import { loadActive, useEnglishView, useRecipe } from "@/lib/client/useRecipe";
import { useWakeLock } from "@/lib/client/wakelock";
import { chime, recognitionSupported, speak, speechSupported, stopSpeaking, useListener } from "@/lib/client/speech";
import { matchIngredient, pickCommand, type VoiceCommand } from "@/lib/voice";
import { hear, missingQuestion } from "@/lib/client/intent";
import { askSwap } from "@/lib/client/swap";
import { applySwaps } from "@/lib/recipe/swaps";
import { screenFor } from "@/lib/client/screenContext";
import type { PhraseMeta } from "@/lib/client/speech";
import { annotateTemperatures, scaleFactor } from "@/lib/units";
import { Nex, NexSays, type NexMood } from "@/components/ui/Nex";
import { moodForStep } from "@/lib/nex";
import { Dialog } from "@/components/ui/Dialog";
import { Qty } from "@/components/recipe/Qty";
import { spokenAmount, spokenHowMuch } from "@/lib/voiceAnswer";
import { StepClip } from "@/components/recipe/VideoEmbed";
import { stepClipRange } from "@/lib/youtube";
import { StageNav } from "@/components/recipe/Stage";
import { VisualCue } from "./VisualCue";
import { PhotoCueImg } from "./PhotoCue";
import { cueFamiliesFor, stepPhotoCue } from "@/lib/cueMatch";
import { CUE_LABEL } from "@/lib/cueLabels";
import { fmt, remaining, useTimers, type KitchenTimer } from "./useTimers";
import { askNex, NexChat, type ChatMsg } from "./NexChat";
import { Rescue } from "./Rescue";
import type { Ingredient, Recipe } from "@/lib/types";

const AWAY_RECAP_MS = 3 * 60_000;
const IDLE_MS = 2 * 60_000; // nex dozes off (or waits with an hourglass if a timer is running) // came back after a phone call / doorbell
const RESUME_RECAP_MS = 20 * 60_000; // opened the recipe again later

export function CookMode({ id, initial, autoStart = false }: { id: string; initial: Recipe | null; autoStart?: boolean }) {
  const hydrated = useHydrated();
  const { recipe: original, status } = useRecipe(id, initial);
  if (!hydrated || status === "loading") {
    return (
      <div className="mx-auto max-w-xl px-4 py-10" aria-busy="true">
        <NexSays mood="ready">Getting the kitchen ready…</NexSays>
      </div>
    );
  }
  if (!original) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-10">
        <NexSays mood="confused">I can&rsquo;t find this recipe.</NexSays>
        <Link className="btn btn-primary" href="/">Add a recipe</Link>
      </div>
    );
  }
  return <CookSession id={id} original={original} autoStart={autoStart} />;
}

function CookSession({ id, original, autoStart }: { id: string; original: Recipe; autoStart: boolean }) {
  const prefs = usePrefs();
  const router = useRouter();
  const progress = useLibrary((s) => s.progress[id]);
  const setProgress = useLibrary((s) => s.setProgress);
  const clearProgress = useLibrary((s) => s.clearProgress);
  const markCooked = useLibrary((s) => s.markCooked);
  const rate = useLibrary((s) => s.rate);
  const saved = useLibrary((s) => s.items[id]);

  const [active] = useState(() => loadActive(id));
  const activeView = useEnglishView(active?.recipe ?? null, prefs.language === "en");
  const recipe = useMemo(() => applySwaps(activeView ?? original, progress?.swaps), [activeView, original, progress?.swaps]);
  const steps = recipe.steps;
  const ingredients = useMemo(() => recipe.ingredients.filter((i) => !i.removed), [recipe.ingredients]);
  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);
  const servings = progress?.servings ?? original.servings ?? null;
  const factor = original.servings && servings ? scaleFactor(original.servings, servings) : (progress?.mult ?? 1);

  const [stepIdx, setStepIdx] = useState(() => Math.min(progress?.stepIdx ?? 0, steps.length));
  const [recap, setRecap] = useState<"resume" | "away" | null>(() =>
    progress && progress.stepIdx > 0 && Date.now() - progress.updatedAt > RESUME_RECAP_MS ? "resume" : null,
  );
  // Coming straight from "Prepare" → start at once (the start card is only for first-time tips or a recap).
  const [started, setStarted] = useState(() => autoStart && !recap && usePrefs.getState().cookCoachSeen);
  const [caption, setCaption] = useState<{ text: string; mood: NexMood; step?: boolean } | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [creatorWords, setCreatorWords] = useState(!prefs.simpleSteps);
  const [panel, setPanel] = useState<null | "nex" | "rescue" | "ingredients">(null);
  // The step's video clip: which step is playing, and muted when started by voice (no tap = no sound allowed).
  const [clip, setClip] = useState<{ step: number; muted: boolean } | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [whistles, setWhistles] = useState(0);
  const [checkIn, setCheckIn] = useState<string | null>(null);
  const [dozing, setDozing] = useState(false);
  const [thinking, setThinking] = useState(false); // AI is working out what a phrase meant // nex nods off when nobody's touched anything for a while

  const wake = useWakeLock(started);

  const step = steps[stepIdx] ?? null;
  const clipRange = stepClipRange(steps, stepIdx); // this step's part of the creator's video
  // nex's pose for this step's technique (chopping, stirring, tossing, simmering…).
  const stepMood: NexMood = step ? moodForStep(step, steps.length) : "celebrate";
  const done = stepIdx >= steps.length;
  const section = step?.sectionId ? recipe.sections.find((s) => s.id === step.sectionId) : null;
  const stepIngredients = (step?.ingredientIds ?? []).map((i) => byId.get(i)).filter(Boolean) as Ingredient[];
  const stepText = step ? annotateTemperatures(!creatorWords && step.eli5Text ? step.eli5Text : step.text) : "";
  // Show the tadka order on the step where the tempering starts (not on every step of a "Tadka" section).
  const tadkaIds = new Set((recipe.tadka ?? []).map((t) => t.ingredientId).filter(Boolean));
  const photoCue = useMemo(
    () =>
      step
        ? stepPhotoCue(
            { text: step.text, doneness: step.doneness, hint: step.visualCueId && step.visualCueId !== "none" ? CUE_LABEL[step.visualCueId] : null },
            cueFamiliesFor(recipe.cuisineRegion),
          )
        : null,
    [step, recipe.cuisineRegion],
  );
  const isTadkaStep = !!step && !!recipe.tadka?.length && (step.visualCueId === "tadka_splutter" || /tadka|tempering|chhaunk|baghar/i.test(step.text) || step.ingredientIds.some((i) => tadkaIds.has(i)));

  /* ---------- speaking + captions ---------- */
  const say = useCallback(
    (text: string, mood: NexMood = "happy") => {
      setDozing(false);
      // Reading the step aloud: the step is already on screen, so the caption doesn't repeat it.
      setCaption({ text, mood, step: /^Step \d+\./.test(text) });
      if (!usePrefs.getState().voiceOn || !speechSupported()) return;
      setSpeaking(true);
      speak(text, usePrefs.getState().language, { onEnd: () => setSpeaking(false), mood });
    },
    [],
  );

  const stepSpeech = useCallback(
    (i: number) => {
      const s = steps[i];
      if (!s) return "";
      const p = usePrefs.getState();
      const text = annotateTemperatures(p.simpleSteps && s.eli5Text ? s.eli5Text : s.text);
      if (p.talkLess) return `Step ${i + 1}. ${text}${s.doneness ? ` Ready when ${s.doneness.replace(/[.!\s]+$/, "")}.` : ""}`;
      const ings = s.ingredientIds.map((x) => byId.get(x)).filter(Boolean) as Ingredient[];
      const need = ings.length ? ` You need: ${ings.map((g) => `${spokenAmount(g, factor, p.measure)} ${g.name}`).join(", ")}.` : "";
      const mins = Math.round((s.timerSec ?? 0) / 60) || 1;
      const t = s.timerSec ? ` About ${mins} minute${mins === 1 ? "" : "s"}.` : s.whistles ? ` ${s.whistles} whistle${s.whistles === 1 ? "" : "s"}.` : "";
      const cue = s.doneness?.replace(/[.!\s]+$/, "") ?? "";
      const ready = cue ? ` It's ready when ${cue.charAt(0).toLowerCase()}${cue.slice(1)}.` : "";
      return `Step ${i + 1}. ${text.replace(/[.!।\s]+$/, "")}.${need}${t}${ready}`;
    },
    [steps, byId, factor],
  );

  /* ---------- navigation ---------- */
  const goTo = useCallback(
    (i: number, speakIt = true) => {
      const next = Math.max(0, Math.min(steps.length, i));
      setStepIdx(next);
      setWhistles(0);
      setCheckIn(null);
      setProgress(id, { stepIdx: Math.min(next, steps.length - 1) });
      if (next >= steps.length) say("Food’s ready! Well done.", "proud");
      else if (speakIt) say(stepSpeech(next), moodForStep(steps[next], steps.length));
    },
    [steps, id, setProgress, say, stepSpeech],
  );

  /* ---------- timers + proactive check-ins ---------- */
  const onTimerDone = useCallback(
    (t: KitchenTimer) => {
      chime();
      const s = steps[t.stepIdx];
      const msg = s?.doneness ? `Time's up for step ${t.stepIdx + 1}. Check: ${s.doneness}.` : `Time's up for step ${t.stepIdx + 1}. Have a look.`;
      setCheckIn(msg);
      say(msg, "time");
    },
    [steps, say],
  );
  const timers = useTimers(onTimerDone);
  const anyRunning = timers.timers.some((t) => t.endsAt && !t.done);
  const idleMood: NexMood | null = dozing ? (anyRunning ? "waiting" : "sleepy") : null;
  useEffect(() => {
    if (!started) return;
    let t = setTimeout(() => setDozing(true), IDLE_MS);
    const wake = () => {
      setDozing(false);
      clearTimeout(t);
      t = setTimeout(() => setDozing(true), IDLE_MS);
    };
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [started, stepIdx]);
  const startStepTimer = useCallback(() => {
    if (!step?.timerSec) return false;
    timers.start(`Step ${step.idx + 1}`, step.timerSec * 1000, step.idx);
    return true;
  }, [step, timers]);

  /* ---------- nex chat ---------- */
  const sendToNex = useCallback(
    async (q: string, channel: "voice" | "text" = "text") => {
      setPanel("nex");
      const msgs: ChatMsg[] = [...chat, { role: "user", content: q }];
      setChat(msgs);
      setChatBusy(true);
      const { reply, mood } = await askNex(recipe, Math.min(stepIdx, steps.length - 1), msgs, channel);
      setChat([...msgs, { role: "assistant", content: reply, mood }]);
      setChatBusy(false);
      say(reply, mood);
    },
    [chat, recipe, stepIdx, steps.length, say],
  );

  /* ---------- voice commands ---------- */
  /** One more whistle (tap or "seeti aayi"); at the last one nex says what to do next. */
  const countWhistle = useCallback(() => {
    const want = step?.whistles ?? 0;
    if (!want) return say("This step has no whistles to count.", "unsure");
    const n = whistles + 1;
    setWhistles(n);
    if (n >= want) say("That's all the whistles. Turn off the flame and let the pressure drop on its own — don't open it yet.", "concerned");
    else say(`${n} of ${want} whistles.`, "ok");
  }, [step, whistles, say]);
  const runCommand = useCallback(
    (c: VoiceCommand) => {
      switch (c.type) {
        case "next":
          return goTo(stepIdx + 1);
        case "back":
          return goTo(stepIdx - 1);
        case "repeat":
          return say(stepSpeech(stepIdx), stepMood);
        case "howMuch": {
          const hit = matchIngredient(c.query, stepIngredients) ?? matchIngredient(c.query, ingredients);
          if (hit) return say(spokenHowMuch(hit, factor, prefs.measure));
          if (stepIngredients.length) return say(stepIngredients.map((g) => `${spokenAmount(g, factor, prefs.measure)} ${g.name}`).join(", "));
          return say("This step doesn't add anything new.", "thinking");
        }
        case "ingredients":
          return setPanel("ingredients");
        case "timerStart":
          if (timers.timers.some((t) => !t.endsAt && !t.done)) return timers.resume();
          return startStepTimer() ? say("Timer started.") : say("This step has no time. Say 'add 5 minutes' to set one.", "thinking");
        case "timerPause":
          timers.pause();
          return say("Paused.");
        case "timerAdd":
          if (!timers.timers.some((t) => !t.done)) timers.start(`Step ${stepIdx + 1}`, c.minutes * 60_000, Math.min(stepIdx, steps.length - 1));
          else timers.add(c.minutes * 60_000);
          return say(`Added ${c.minutes} minute${c.minutes === 1 ? "" : "s"}.`);
        case "rescue":
          return setPanel("rescue");
        case "ask":
          return void sendToNex(c.question, "voice");
        case "missing": {
          // A swap the recipe follows (chips, step text, what nex reads), or nex's advice if it isn't in the recipe.
          const ing = matchIngredient(c.query, ingredients);
          if (!ing) return void sendToNex(missingQuestion(c), "voice");
          setThinking(true);
          void askSwap(original, ing, c.said).then(({ reply }) => {
            setThinking(false);
            say(reply, "tip");
          });
          return;
        }
        case "stopListening":
          return prefs.set({ handsFree: false });
        case "scroll":
          return scrollPage(c.dir);
        case "check":
        case "checkAll":
          return goTo(stepIdx + 1); // "onions done" while cooking = this step is done
        case "units":
          prefs.set({ measure: c.system });
          return say(c.system === "metric" ? "Showing grams." : c.system === "us" ? "Showing cups." : "Showing katori and chammach.", "ok");
        case "setting":
          prefs.set({ [c.key]: c.value });
          if (c.key === "voiceOn" && !c.value) return stopSpeaking();
          return say(c.key === "talkLess" ? (c.value ? "Okay, I'll keep it short." : "Okay, I'll explain more.") : c.key === "simpleSteps" ? "Okay." : "I'll read aloud.", "ok");
        case "servings":
        case "scale": {
          const base = original.servings;
          if (base) setProgress(id, { servings: c.type === "servings" ? c.n : Math.max(1, Math.round(base * c.factor)) });
          else setProgress(id, { mult: c.type === "servings" ? c.n : c.factor });
          return say("Done — I've changed the amounts.", "ok");
        }
        case "modifier":
        case "modifierOff":
          return say("Change the version on the overview before you start cooking.", "explaining");
        case "whistle":
          return countWhistle();
        case "videoStop":
          return setClip(null);
        case "video":
          if (recipe.videoId && step?.timestampSec != null) {
            setClip({ step: stepIdx, muted: true });
            return say("Here's this step in the video.", "explaining");
          }
          return say("There's no video for this step.", "unsure");
        case "goto":
          if (c.step) return c.step >= 1 && c.step <= steps.length ? goTo(c.step - 1) : say(`This recipe has ${steps.length} steps.`, "unsure");
          if (c.stage && c.stage !== "cook") return router.push(c.stage === "overview" ? `/r/${id}` : `/r/${id}/${c.stage}`);
          return;
        default:
          return;
      }
    },
    [countWhistle, recipe.videoId, step, router, goTo, stepIdx, stepMood, say, stepSpeech, stepIngredients, ingredients, factor, prefs, timers, startStepTimer, sendToNex, steps.length, original, setProgress, id],
  );
  /** Cook mode as the voice AI sees it: the step, the next one, the buttons here, timers and whistles. */
  const cookScreen = useCallback(() => {
    const live = timers.timers.filter((t) => !t.done).map((t) => `timer "${t.label}" ${t.endsAt ? `${fmt(remaining(t, Date.now()))} left` : "paused"}`);
    return screenFor(recipe, {
      stage: "cook",
      factor,
      measure: prefs.measure,
      servings: progress?.servings ?? original.servings ?? null,
      version: active?.summary ?? null,
      extra: `step ${stepIdx + 1} of ${steps.length}${section ? ` (${section.title})` : ""}`,
      now: step ? `${step.text}${step.doneness ? ` [ready when: ${step.doneness}]` : ""}` : null,
      next: steps[stepIdx + 1]?.text ?? "this is the last step",
      withSteps: true,
      actions: [
        "Next / Back (one step)",
        "Repeat (read the step again)",
        ...(step?.timerSec ? [`Start the ${fmt(step.timerSec * 1000)} timer; pause; add minutes`] : ["Add a timer (\"add 5 minutes\")"]),
        ...(step?.whistles ? [`Count a whistle (${whistles} of ${step.whistles} heard)`] : []),
        ...(recipe.videoId && step?.timestampSec != null ? ["Watch the video at this step"] : []),
        "Go to step N",
        "Ask nex (any cooking question)",
        "Help! (too salty, burning, stuck…)",
        "All ingredients list",
        "Read aloud on/off; Hands-free on/off; simple words / creator's words",
      ],
      state: [...live, ...(step?.whistles ? [`whistles ${whistles} of ${step.whistles}`] : []), ...(step?.flame ? [`flame: ${step.flame}`] : [])],
    });
  }, [recipe, factor, prefs.measure, progress?.servings, original.servings, active?.summary, stepIdx, steps, section, step, timers.timers, whistles]);
  // Later commands of a voice fix (undo, then the right action) must see the step the first one moved to.
  const runRef = useRef(runCommand);
  useEffect(() => {
    runRef.current = runCommand;
  }, [runCommand]);
  // The orchestrator: known phrases on the device, Claude Haiku (with the step for context) only when needed,
  // a stronger model when the cook says nex got it wrong ("no no, I meant…").
  const onPhrase = useCallback(
    async (heard: string, alternatives: string[], meta?: PhraseMeta) => {
      const think = (on: boolean) => {
        setThinking(on);
        thinkingCue(on, usePrefs.getState().voiceOn);
      };
      const r = await hear(heard, alternatives, { stage: "cook", recipeId: recipe.id, step: step?.text ?? null, items: stepIngredients.map((g) => g.name), screen: cookScreen() }, think, { retranscribe: meta?.retranscribe });
      if (r.via === "ai" && !r.commands.length && !r.say) setCaption({ text: "I didn't catch that. Could you say it another way?", mood: "confused" });
      r.commands.forEach((c, i) => (i === 0 ? runCommand(c) : setTimeout(() => runRef.current(c), 150 * i)));
      if (r.say) setTimeout(() => say(r.say!, "oops"), 150 * r.commands.length + 50);
    },
    [runCommand, recipe.id, step, stepIngredients, say, cookScreen],
  );
  // Cooking has long quiet waits (simmering, soaking), so listening pauses after 10 quiet minutes, not 3.
  const listener = useListener({ enabled: started && prefs.handsFree && !done, paused: speaking || panel === "nex", lang: prefs.language, onPhrase, pick: pickCommand, idleMs: 10 * 60_000, recipeId: recipe.id, hints: [...new Set(recipe.ingredients.flatMap((i) => [i.name, i.nameEn]))].join(", ") });

  /* ---------- keyboard + interruptions ---------- */
  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      if (panel || (e.target as HTMLElement)?.closest("input, textarea, select")) return;
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        goTo(stepIdx + 1);
      } else if (e.key === "ArrowLeft") goTo(stepIdx - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started, panel, goTo, stepIdx]);

  const hiddenAt = useRef<number | null>(null);
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now();
        stopSpeaking();
      } else if (hiddenAt.current && Date.now() - hiddenAt.current > AWAY_RECAP_MS && stepIdx < steps.length) {
        setRecap("away");
        hiddenAt.current = null;
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [stepIdx, steps.length]);

  useEffect(() => () => stopSpeaking(), []);

  // Auto-start: read the first step aloud once the screen is up.
  useEffect(() => {
    if (!started || !autoStart) return;
    const t = setTimeout(() => {
      setProgress(id, { stage: "cook" });
      say(stepSpeech(stepIdx), stepMood);
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function begin() {
    setStarted(true);
    setRecap(null);
    setProgress(id, { stage: "cook" });
    if (!prefs.cookCoachSeen) prefs.set({ cookCoachSeen: true });
    say(stepSpeech(stepIdx), stepMood);
  }

  /* ---------- render ---------- */
  if (!started || recap) {
    return (
      <StartCard
        recipe={recipe}
        stepIdx={stepIdx}
        recap={recap}
        modName={active?.summary ?? null}
        firstTime={!prefs.cookCoachSeen}
        onBegin={begin}
        onRestart={() => {
          goTo(0, false);
          setRecap(null);
        }}
      />
    );
  }

  if (done) {
    return (
      <Finish
        recipe={recipe}
        cookedCount={saved?.cookedCount ?? 0}
        rating={saved?.rating ?? null}
        onRate={(n) => rate(id, n)}
        onBack={() => goTo(steps.length - 1)}
        onCooked={(photo) => {
          markCooked(id, photo);
          clearProgress(id);
        }}
      />
    );
  }

  const progressPct = ((stepIdx + 1) / steps.length) * 100;
  const liveTimers = timers.timers;

  return (
    <div className="flex h-[100dvh] flex-col bg-background">
      {/* top bar */}
      <header className="border-b border-border bg-surface px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <Link href={`/r/${id}`} className="btn btn-ghost btn-sm !px-3" aria-label="Leave cook mode">✕</Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{recipe.title}</p>
            <p className="text-xs text-muted">
              Step {stepIdx + 1} of {steps.length}
              {section ? ` · ${section.title}` : ""}
              {wake.active ? " · screen stays on" : ""}
            </p>
          </div>
          <LangToggle className="hidden sm:flex" />
          {/* Ask nex: a tap away; in hands-free just say "nex, …" (the hint is in the bottom bar). */}
          {!prefs.handsFree && (
            <button className="chip" data-tour="cook-help" onClick={() => setPanel("nex")}>
              <span aria-hidden>💬</span>
              <span className="sr-only sm:not-sr-only">Ask nex</span>
            </button>
          )}
          <button
            className="chip"
            aria-pressed={prefs.voiceOn}
            onClick={() => {
              if (prefs.voiceOn) stopSpeaking();
              prefs.set({ voiceOn: !prefs.voiceOn });
            }}
          >
            <span aria-hidden>{prefs.voiceOn ? "🔊" : "🔇"}</span>
            <span className="sr-only sm:not-sr-only">Read aloud</span>
          </button>
          {recognitionSupported() && (
            <button
              className="chip"
              data-tour="cook-mic"
              aria-pressed={prefs.handsFree}
              onClick={() => {
                if (!prefs.handsFree) listener.resume();
                prefs.set({ handsFree: !prefs.handsFree });
              }}
            >
              <span aria-hidden>🎙️</span>
              <span className="sr-only sm:not-sr-only">Hands-free</span>
            </button>
          )}
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={stepIdx + 1} aria-label="Recipe progress">
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${progressPct}%` }} />
        </div>
      </header>

      {/* step */}
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2 lg:py-4">
        <div className="mx-auto max-w-2xl space-y-3 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start lg:gap-8 lg:space-y-0">
          <div className="space-y-3">
          {step?.flame && (
            <p className={clsx("inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-bold", step.flame === "high" ? "bg-chilli-soft text-chilli" : step.flame === "medium" ? "bg-haldi-soft" : "bg-sky-soft")}>
              <span aria-hidden>🔥</span> {step.flame} flame
            </p>
          )}
          <div className="flex items-start gap-3">
            {/* nex reads each step to you: always beside the instruction, with a pose for the job (stirring, waiting…). */}
            <Nex mood={idleMood ?? stepMood} seed={stepIdx} size={56} className="shrink-0 lg:!h-[84px] lg:!w-[84px]" />
            <h1 className="min-w-0 font-display font-bold leading-snug tracking-tight" style={{ fontSize: "clamp(1.35rem, min(3.6vw, 5.2vh), 2.6rem)" }} aria-live="polite">
              {stepText}
            </h1>
          </div>
          {step?.modifiedBy && <p className="text-sm font-semibold text-estimate">Changed for your “{active?.summary ?? step.modifiedBy}” version</p>}
          {step?.eli5Text && step.eli5Text !== step.text && (
            <button className="text-sm font-semibold text-primary underline" onClick={() => setCreatorWords((v) => !v)}>
              {creatorWords ? "Simple words" : "Creator's words"}
            </button>
          )}

          {stepIngredients.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Add in this step">
              {/* Compact chips sized to their words, with big readable text (glanceable from the stove). */}
              {stepIngredients.map((g) => (
                <li key={g.id} className={clsx("inline-flex max-w-full items-baseline gap-2 rounded-2xl border border-border bg-surface px-3 py-1 text-xl shadow-sm lg:text-2xl", g.swap?.skipped && "opacity-60")}>
                  <IngIcon ing={g} size={32} className="self-center" />
                  <Qty ing={g} factor={factor} system={prefs.measure} />
                  <span className={clsx("min-w-0 font-semibold", g.swap?.skipped && "line-through")}>
                    {g.name}
                    {g.swap?.skipped ? (
                      <span className="text-base font-normal text-muted no-underline lg:text-lg"> · skip</span>
                    ) : g.swap ? (
                      <span className="text-base font-normal text-leaf lg:text-lg"> · instead of {g.swap.from}</span>
                    ) : (
                      g.prep && <span className="text-base font-normal text-muted lg:text-lg"> · {g.prep}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2">
            {step?.timerSec ? (
              <button className="btn btn-primary btn-sm" onClick={startStepTimer}>
                ⏱ {fmt(step.timerSec * 1000)} timer
              </button>
            ) : null}
            {step?.whistles ? (
              <button
                className="btn btn-ghost btn-sm"
                onClick={countWhistle}
                aria-label={`Count a whistle. ${whistles} of ${step.whistles} heard`}
              >
                🔔 Whistle {whistles}/{step.whistles}
              </button>
            ) : null}
            {recipe.videoId && step?.timestampSec != null && (
              <button className="btn btn-ghost btn-sm" aria-pressed={clip?.step === stepIdx} onClick={() => setClip(clip?.step === stepIdx ? null : { step: stepIdx, muted: false })} title="This step in the creator's video (or say “show me”)">
                ▶ Watch{clipRange ? ` ${Math.floor(clipRange.start / 60)}:${String(Math.floor(clipRange.start % 60)).padStart(2, "0")}` : ""}
              </button>
            )}
            <button className="btn btn-ghost btn-sm" onClick={() => say(stepSpeech(stepIdx), stepMood)}>↻ Repeat</button>
          </div>
          {recipe.videoId && clipRange && clip?.step === stepIdx && (
            <StepClip
              videoId={recipe.videoId}
              title={recipe.title}
              range={clipRange}
              label={`Step ${stepIdx + 1}`}
              muted={clip.muted}
              onClose={() => setClip(null)}
            />
          )}

          </div>
          <div className="space-y-4">


          {isTadkaStep && recipe.tadka && (
            <section className="card border-haldi bg-haldi-soft p-3 lg:p-4" aria-labelledby="tadka-h">
              <h2 id="tadka-h" className="mb-1.5 font-display text-base font-bold lg:mb-2 lg:text-lg">Tadka order — it&rsquo;s fast!</h2>
              <ol className="space-y-1 text-sm lg:space-y-1.5 lg:text-base">
                {recipe.tadka.map((t, i) => {
                  const ing = t.ingredientId ? byId.get(t.ingredientId) : null;
                  return (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-foreground text-xs font-bold text-surface">{i + 1}</span>
                      <p className="min-w-0 leading-snug lg:truncate" title={`${t.name} — ${t.cue}`}>
                        <span className="font-bold">{t.name}</span> {ing && <Qty ing={ing} factor={factor} system={prefs.measure} />}{" "}
                        <span className="text-muted">— {t.cue}</span>
                      </p>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {photoCue ? (
            // What "ready" looks like, as a photo: the picture leads, the words sit beside it.
            <section className="card flex items-center gap-3 p-3" aria-label="What it should look like">
              <PhotoCueImg cue={photoCue} width={136} caption={false} className="shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-bold leading-tight">
                  {photoCue.label}
                  {photoCue.note && <span className="block text-sm font-normal text-muted">{photoCue.note}</span>}
                </p>
                {step?.doneness && (
                  <p className="text-base lg:text-lg">
                    <span className="font-bold">Ready when: </span>
                    {step.doneness}
                  </p>
                )}
              </div>
            </section>
          ) : (
                    <section className="card flex items-center gap-3 p-3" aria-label="nex">
            <div className="min-w-0 flex-1 space-y-1.5">
              {/* No photo fits this step: the animated drawing. */}
              {step?.visualCueId && step.visualCueId !== "none" && <VisualCue id={step.visualCueId} size={80} />}
              {step?.doneness ? (
                <p className="text-base lg:text-lg">
                  <span className="font-bold">Ready when: </span>
                  {step.doneness}
                </p>
              ) : (
                !step?.visualCueId && <p className="text-lg text-muted">{idleMood === "sleepy" ? "Tap anything when you're back." : stepIdx === 0 ? "Let's begin!" : "You're doing great."}</p>
              )}
            </div>
          </section>
          )}

          </div>
        </div>
      </div>

      {/* timers */}
      {liveTimers.length > 0 && (
        <div className="flex gap-2 overflow-x-auto border-t border-border bg-surface-2 px-3 py-2" aria-label="Timers">
          {liveTimers.map((t) => {
            const left = remaining(t, timers.now);
            return (
              <div key={t.id} className={clsx("card flex shrink-0 items-center gap-1.5 px-2 py-1", t.done && "border-chilli bg-chilli-soft")} role="timer" aria-label={`${t.label}: ${t.done ? "done" : fmt(left)}`}>
                <span className="text-xs font-semibold text-muted">{t.label}</span>
                <span className="min-w-[3.5ch] font-mono text-xl font-bold tabular-nums">{t.done ? "Done" : fmt(left)}</span>
                {!t.done && (
                  <>
                    <button className="btn btn-ghost btn-sm !min-h-[36px] !px-2" onClick={() => timers.add(-60_000, t.id)} aria-label="One minute less">−1</button>
                    <button className="btn btn-ghost btn-sm !min-h-[36px] !px-2" onClick={() => timers.add(60_000, t.id)} aria-label="One minute more">+1</button>
                    <button className="btn btn-ghost btn-sm !min-h-[36px] !px-2" onClick={() => (t.endsAt ? timers.pause(t.id) : timers.resume(t.id))} aria-label={t.endsAt ? "Pause" : "Resume"}>
                      {t.endsAt ? "❚❚" : "▶"}
                    </button>
                  </>
                )}
                <button className="btn btn-ghost btn-sm !min-h-[36px] !px-2" onClick={() => timers.dismiss(t.id)} aria-label="Remove timer">✕</button>
              </div>
            );
          })}
        </div>
      )}

      {/* One bar: back · what nex is saying / hearing · next. Big enough for a knuckle, small enough to keep the step in view. */}
      <div className="shrink-0 border-t border-border bg-surface pb-[max(0.5rem,env(safe-area-inset-bottom))]" aria-live="polite">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_2fr] items-center gap-2 px-3 pt-2 lg:grid-cols-[9rem_minmax(0,1fr)_12rem]">
          <button className="btn btn-ghost order-2 !min-h-[56px] !rounded-2xl text-lg lg:order-1" onClick={() => goTo(stepIdx - 1)} disabled={stepIdx === 0}>
            ← Back
          </button>
          <div className="order-1 col-span-2 flex min-w-0 items-center gap-2 lg:order-2 lg:col-span-1">
            <Nex size={36} seed={stepIdx} mood={idleMood ?? (listener.state === "listening" && !speaking ? "listening" : caption?.mood ?? stepMood)} />
            <p className="line-clamp-2 min-w-0 flex-1 text-sm">
              {listener.interim ? (
                <span className="font-semibold text-leaf">&ldquo;{listener.interim}…&rdquo;</span>
              ) : listener.work ? (
                <span className="font-semibold text-leaf">{listener.work === "hearing" ? "Hearing you…" : "Writing it down…"}</span>
              ) : thinking ? (
                <span className="flex items-center gap-1.5 font-semibold text-primary" role="status">
                  <span className="thinking-dots" aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                  Working out what you meant…
                </span>
              ) : checkIn ?? (caption && !caption.step ? caption.text : null) ?? (
                <span className="text-muted">
                  {prefs.handsFree ? "Say “next”, “repeat”, or “nex, how long…?”" : "Tap 💬 to ask nex anything."}
                </span>
              )}
            </p>
            {speaking && (
              <button className="chip shrink-0 !min-h-[32px] !px-2.5 text-xs font-bold" onClick={() => stopSpeaking()} aria-label="Stop nex talking">
                ■ Stop
              </button>
            )}
            {listener.state === "listening" && <span className="shrink-0 text-xs font-bold text-leaf">● listening</span>}
            {prefs.handsFree && <MicPicker compact className="hidden shrink-0 md:flex" />}
            {listener.state === "idle" && (
              <button className="shrink-0 text-xs font-bold text-primary underline" onClick={listener.resume}>🎙️ paused — tap to listen</button>
            )}
            {listener.state === "denied" && <span className="shrink-0 text-xs font-bold text-chilli">mic blocked</span>}
          </div>
          <button className="btn btn-primary order-3 !min-h-[56px] !rounded-2xl text-xl" data-tour="cook-next" onClick={() => goTo(stepIdx + 1)}>
            {stepIdx === steps.length - 1 ? "Finish ✓" : "Next →"}
          </button>
        </div>
      </div>

      <Dialog open={panel === "nex"} onClose={() => setPanel((p) => (p === "nex" ? null : p))} title="Ask nex">
        <NexChat recipe={recipe} stepIdx={stepIdx} messages={chat} busy={chatBusy} onSend={(q) => void sendToNex(q)} />
        <button className="btn btn-ghost btn-sm mt-3 w-full !text-chilli" onClick={() => setPanel("rescue")}>🆘 Something went wrong? Too salty, burning…</button>
      </Dialog>
      <Dialog open={panel === "rescue"} onClose={() => setPanel((p) => (p === "rescue" ? null : p))} title="Something went wrong?">
        <Rescue recipe={recipe} stepIdx={stepIdx} onSpeak={(t, m) => say(t, m)} />
      </Dialog>
      <Dialog open={panel === "ingredients"} onClose={() => setPanel((p) => (p === "ingredients" ? null : p))} title="Everything you need">
        <ul className="divide-y divide-border">
          {ingredients.map((g) => (
            <li key={g.id} className="flex items-center gap-2 py-2">
              <IngIcon ing={g} size={28} />
              <span className="flex-1 font-semibold">{g.name}</span>
              <Qty ing={g} factor={factor} system={prefs.measure} />
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}


/* ---------------- start / recap ---------------- */

function StartCard({ recipe, stepIdx, recap, modName, firstTime, onBegin, onRestart }: { recipe: Recipe; stepIdx: number; recap: "resume" | "away" | null; modName: string | null; firstTime: boolean; onBegin: () => void; onRestart: () => void }) {
  const prev = recipe.steps[stepIdx - 1];
  const cur = recipe.steps[stepIdx];
  const canListen = recognitionSupported();
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-2xl flex-col gap-6 px-4 py-5">
      <StageNav id={recipe.id} current="cook" />
      <div className="flex flex-1 flex-col justify-center gap-5">
      {recap ? (
        <NexSays mood="hello" seed={stepIdx} size={80}>
          <p className="font-bold">{recap === "away" ? "Welcome back!" : "Let's pick up where you left off."}</p>
          {prev && <p className="mt-1 text-muted">Last done: <span className="text-foreground">step {stepIdx}. {prev.text}</span></p>}
          {cur && <p className="mt-1">Now: <span className="font-semibold">step {stepIdx + 1}. {cur.text}</span></p>}
          {recap === "away" && <p className="mt-1 text-sm text-muted">Check the pan first.</p>}
        </NexSays>
      ) : (
        <NexSays mood="ready" size={80}>
          <p className="font-bold">Chalo, let&rsquo;s cook {recipe.title}!</p>
          <p className="text-muted">
            {recipe.steps.length} steps, by {recipe.creator.name}
            {modName ? ` · your “${modName}” version` : ""}.
          </p>
        </NexSays>
      )}

      {firstTime && (
        <section className="card space-y-3 p-4" aria-labelledby="coach-h">
          <h2 id="coach-h" className="font-display text-lg font-bold">How cook mode works</h2>
          <ul className="space-y-2">
            <li className="flex gap-3"><span aria-hidden className="text-2xl">👇</span><span><b>Big buttons</b> — tap with a knuckle</span></li>
            <li className="flex gap-3"><span aria-hidden className="text-2xl">🔊</span><span>I <b>read each step aloud</b></span></li>
            {canListen && <li className="flex gap-3"><span aria-hidden className="text-2xl">🎙️</span><span><b>Hands-free:</b> say “next”, “repeat”, “how much cumin?”</span></li>}
            <li className="flex gap-3"><span aria-hidden className="text-2xl">🆘</span><span><b>Help!</b> if it goes wrong</span></li>
            <li className="flex gap-3"><span aria-hidden className="text-2xl">💡</span><span>Screen stays on</span></li>
          </ul>
        </section>
      )}

      <button className="btn btn-primary w-full text-xl" style={{ minHeight: 72 }} onClick={onBegin} autoFocus data-tour="cook-begin">
        {recap || stepIdx > 0 ? `Continue from step ${stepIdx + 1}` : "Let's cook"} →
      </button>
      {(recap || stepIdx > 0) && (
        <button className="btn btn-ghost w-full" onClick={onRestart}>Start again from step 1</button>
      )}
      <Link className="text-center font-semibold text-primary underline" href={`/r/${recipe.id}/prep`}>← Back to prepare</Link>
      </div>
    </div>
  );
}

/* ---------------- finish ---------------- */

function Finish({ recipe, cookedCount, rating, onRate, onCooked, onBack }: { recipe: Recipe; cookedCount: number; rating: number | null; onRate: (n: number) => void; onCooked: (photo: string | null) => void; onBack: () => void }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [savedIt, setSavedIt] = useState(false);
  async function pick(file: File | undefined) {
    if (!file) return;
    setPhoto(await shrink(file));
  }
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col justify-center gap-5 px-4 py-8 text-center">
      <Nex mood={savedIt ? (cookedCount > 1 ? "proud" : "love") : rating === 5 ? "delicious" : "celebrate"} seed={cookedCount} size={140} className="mx-auto" label="nex, proud of you" />
      <h1 className="font-display text-3xl font-bold">Food’s ready!</h1>
      <p className="text-lg">nex is proud of you.</p>
      {savedIt ? (
        <p className="card p-4 font-bold text-leaf">🏅 Cooked it{cookedCount > 1 ? ` — ${cookedCount} times now!` : "!"} Saved in your kitchen notebook.</p>
      ) : (
        <>
          <div className="card space-y-3 p-4">
            <p className="font-semibold">How did it turn out?</p>
            <div className="flex justify-center gap-1" role="radiogroup" aria-label="Your rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} className="h-12 w-12 text-3xl" onClick={() => onRate(n)}>
                  {rating != null && n <= rating ? "★" : "☆"}
                </button>
              ))}
            </div>
            <label className="btn btn-ghost w-full cursor-pointer">
              📷 {photo ? "Change photo" : "Add a photo (stays on this phone)"}
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
            </label>
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="Your dish" className="mx-auto max-h-48 rounded-xl" />
            )}
          </div>
          <button
            className="btn btn-primary w-full text-xl"
            style={{ minHeight: 64 }}
            onClick={() => {
              onCooked(photo);
              setSavedIt(true);
            }}
          >
            Mark as cooked ✓
          </button>
        </>
      )}
      <div className="flex flex-col gap-2">
        <Link href={`/r/${recipe.id}`} className="btn btn-ghost">Back to the recipe</Link>
        {!savedIt && <button className="text-sm font-semibold text-primary underline" onClick={onBack}>Oops, I&rsquo;m not done — go back a step</button>}
        <Link href="/" className="text-sm font-semibold text-primary underline">Cook something else</Link>
      </div>
      <p className="text-sm text-muted">Say thanks to {recipe.creator.name}!</p>
    </div>
  );
}

/** Shrinks a photo to a small JPEG data URL so it fits in on-device storage. Never uploaded. */
async function shrink(file: File): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.7);
  } catch {
    return null;
  }
}
