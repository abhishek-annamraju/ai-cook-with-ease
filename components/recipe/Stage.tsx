"use client";
import { scrollPage } from "@/lib/client/scrollPage";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { usePrefs } from "@/lib/client/prefs";
import { recognitionSupported, speak, speechSupported, stopSpeaking, useListener } from "@/lib/client/speech";
import { matchIngredient, pickCommand, type VoiceCommand } from "@/lib/voice";
import { askSwap } from "@/lib/client/swap";
import { thinkingCue } from "@/lib/client/speech";
import { MicPicker } from "@/components/ui/MicPicker";
import { escalate, handOver, hear, missingQuestion, takeHandOver, type HearResult, type ScreenContext } from "@/lib/client/intent";
import { askNex } from "@/components/cook/NexChat";
import type { Recipe } from "@/lib/types";
import { NexSays } from "@/components/ui/Nex";
import type { RecipeStage } from "@/lib/client/library";
import type { RecipeFlow } from "./useRecipeFlow";

export const STAGES: Array<{ key: RecipeStage; label: string; href: (id: string) => string }> = [
  { key: "overview", label: "Overview", href: (id) => `/r/${id}` },
  { key: "ingredients", label: "Ingredients", href: (id) => `/r/${id}/ingredients` },
  { key: "prep", label: "Prepare", href: (id) => `/r/${id}/prep` },
  { key: "cook", label: "Cook", href: (id) => `/r/${id}/cook` },
];

/** 1 Overview · 2 Ingredients · 3 Prepare · 4 Cook — where you are, and a way back to any stage. */
export function StageNav({ id, current, onGo }: { id: string; current: RecipeStage; onGo?: (s: RecipeStage) => void }) {
  const at = STAGES.findIndex((s) => s.key === current);
  // Just where you are: small numbered dots, and the name of the current step only.
  return (
    <nav aria-label="Recipe stages" className="print:hidden">
      <ol className="flex items-center gap-1.5">
        {STAGES.map((s, i) => {
          const state = i < at ? "done" : i === at ? "current" : "next";
          return (
            <li key={s.key}>
              <Link
                href={s.href(id)}
                onClick={() => onGo?.(s.key)}
                aria-current={state === "current" ? "step" : undefined}
                title={`${i + 1}. ${s.label}`}
                className={clsx("flex min-h-[44px] items-center gap-2 rounded-full", state === "current" ? "pr-2 font-bold" : "text-muted hover:text-foreground")}
              >
                <span
                  aria-hidden
                  className={clsx(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold",
                    state === "current" && "bg-primary text-white",
                    state === "done" && "bg-leaf-soft text-leaf",
                    state === "next" && "border-2 border-border",
                  )}
                >
                  {state === "done" ? "✓" : i + 1}
                </span>
                <span className={clsx(state !== "current" && "sr-only")}>
                  <span className="sr-only">Step {i + 1} of {STAGES.length}: </span>
                  {s.label}
                  {state === "done" && <span className="sr-only"> (done)</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Back / Next for the guided flow. Fixed at the bottom on phones; part of the page on wide screens. */
export interface StageFooterProps {
  back?: { href: string; label: string };
  next: { href: string; label: string; tour?: string };
  onNext?: () => void;
  onBack?: () => void;
  hint?: React.ReactNode;
}

/** Phones/tablets: a fixed bar at the bottom. (Wide screens show Back/Next in the stage row instead.) */
export function StageFooter({ back, next, onNext, onBack, hint }: StageFooterProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 px-4 py-3 backdrop-blur print:hidden lg:hidden">
      <div className="mx-auto flex max-w-[1200px] items-center gap-3">
        {back ? (
          <Link href={back.href} onClick={onBack} className="btn btn-ghost">
            ← <span className="hidden sm:inline">{back.label}</span><span className="sr-only sm:hidden">{back.label}</span>
          </Link>
        ) : (
          <span />
        )}
        <p className="hidden flex-1 text-center text-muted sm:block">{hint}</p>
        <Link href={next.href} onClick={onNext} data-tour={next.tour} className="btn btn-primary ml-auto min-w-[12rem] flex-1 text-lg sm:flex-none">
          {next.label} →
        </Link>
      </div>
    </div>
  );
}

/** Loading / not-found states shared by every stage. Renders children only when the recipe is ready. */
export function RecipeGate({ flow, children }: { flow: RecipeFlow; children: (f: RecipeFlow & { recipe: NonNullable<RecipeFlow["recipe"]>; original: NonNullable<RecipeFlow["original"]> }) => React.ReactNode }) {
  if (!flow.hydrated || flow.status === "loading" || (!flow.recipe && flow.status !== "missing")) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10" aria-busy="true">
        <NexSays mood="reading">Opening the recipe…</NexSays>
      </div>
    );
  }
  if (!flow.recipe || !flow.original) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-10">
        <NexSays mood="confused">
          <p className="font-bold">I can&rsquo;t find this recipe in my book.</p>
          <p className="text-muted">It may have been removed by the creator, or it was saved on another phone.</p>
        </NexSays>
        <Link href="/" className="btn btn-primary">Add a recipe</Link>
      </div>
    );
  }
  return <>{children(flow as never)}</>;
}

export interface StageVoiceProps {
  text: string; // what nex reads for this stage
  next?: { href: string; stage: RecipeStage };
  back?: { href: string; stage: RecipeStage };
  /** Stage-specific actions (tick an ingredient, apply a version…). Return true when handled. */
  /** true = handled; "unresolved" = understood the kind of command but nothing here matches (the AI gets a look). */
  onCommand?: (c: VoiceCommand, say: (t: string) => void) => boolean | "unresolved";
  /** For the AI fallback: what's on screen, so "the jeera one" or "let's go ahead" can be understood. */
  stage: RecipeStage;
  recipe?: Recipe | null;
  items?: string[];
  /** The page as the cook sees it (buttons, state), so the AI understands requests in context. */
  screen?: ScreenContext;
}

/**
 * Hands-free on every stage: 🔊 reads the stage aloud; 🎙️ listens for "next/agla", "back/peeche", "repeat/dobara".
 * With hands-free on, nex greets each stage briefly. Hearing uses OpenAI speech to text (only while someone
 * speaks) or the browser's speech service, as the admin chose.
 */
export function StageVoice({ voice, onGo }: { voice: StageVoiceProps; onGo?: (s: RecipeStage) => void }) {
  const [navSlot] = useState<HTMLElement | null>(() => (typeof document === "undefined" ? null : document.getElementById("nav-voice-slot")));
  const router = useRouter();
  const prefs = usePrefs();
  const [speaking, setSpeaking] = useState(false);
  const [lastSaid, setLastSaid] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [joined, setJoined] = useState<string | null>(null);
  /** The AI is working out what was said: shown, and a soft sound for a cook who isn't looking. */
  const think = (on: boolean) => {
    setThinking(on);
    thinkingCue(on, usePrefs.getState().voiceOn);
  }; // the whole phrase, when a pause split it (or OpenAI re-heard it)
  const say = (t: string) => {
    setLastSaid(t);
    if (!speechSupported() || !usePrefs.getState().voiceOn) return;
    setSpeaking(true);
    speak(t, usePrefs.getState().language, { onEnd: () => setSpeaking(false) });
  };
  const go = (to?: { href: string; stage: RecipeStage }): boolean => {
    if (!to) return false;
    stopSpeaking();
    onGo?.(to.stage);
    router.push(to.href);
    return true;
  };
  /** Runs what the orchestrator decided. If one command moves to another stage, the rest (and nex's reply) go with it. */
  const apply = (r: HearResult, heard?: { text: string; alternatives: string[] }) => {
    for (let i = 0; i < r.commands.length; i++) {
      const res = run(r.commands[i]);
      if (res === "unresolved") {
        // The on-device rule matched, but nothing here fits: let the cheap AI read the whole phrase once.
        if (r.via === "device" && heard) {
          setThinking(true);
          void escalate(heard.text, heard.alternatives, ctx()).then((c) => {
            setThinking(false);
            if (c.type === "none" || run(c) === "unresolved") say("I couldn't find that here. Could you say it another way?");
          });
        } else say("I couldn't find that here. Could you say it another way?");
        return;
      }
      if (res) {
        const rest = r.commands.slice(i + 1);
        if (rest.length || r.say) handOver({ commands: rest, say: r.say });
        return;
      }
    }
    if (r.say) say(r.say);
    // The AI looked and couldn't place it: show it (not spoken, so background talk doesn't make nex chatty).
    else if (r.via === "ai" && !r.commands.length) setLastSaid("I didn't catch that. Could you say it another way?");
  };
  const listener = useListener({
    enabled: prefs.handsFree,
    paused: speaking,
    lang: prefs.language,
    pick: pickCommand,
    idleMs: 3 * 60_000,
    recipeId: voice.recipe?.id,
    // Recipe words help OpenAI hearing spell "hing" / "hara dhaniya" right.
    hints: voice.recipe ? [...new Set(voice.recipe.ingredients.flatMap((i) => [i.name, i.nameEn]))].join(", ") : undefined,
    onPhrase: async (heard, alternatives, meta) => {
      // The orchestrator decides: on-device match (free), Claude Haiku for what it can't place, a stronger model to
      // fix a mistake ("no no, I meant…"), or ignore.
      const r = await hear(heard, alternatives, ctx(), think, { retranscribe: meta?.retranscribe });
      setJoined(r.heard && r.heard !== heard ? r.heard : null);
      apply(r, { text: r.heard ?? heard, alternatives });
    },
  });
  const ctx = () => ({ stage: voice.stage, recipeId: voice.recipe?.id, items: voice.items, screen: voice.screen });
  /** Returns true when it moved to another stage, "unresolved" when this screen has nothing that matches. */
  const run = (c: VoiceCommand): boolean | "unresolved" => {
      const handled = voice.onCommand?.(c, say);
      if (handled === "unresolved") return "unresolved";
      if (handled) return false;
      // "I don't have hing": nex suggests a swap (or skip) and the recipe follows; not in the recipe → just advice.
      if (c.type === "missing") {
        const ing = voice.recipe ? matchIngredient(c.query, voice.recipe.ingredients) : null;
        if (ing && voice.recipe) {
          setThinking(true);
          void askSwap(voice.recipe, ing, c.said).then(({ reply }) => {
            setThinking(false);
            say(reply);
          });
          return false;
        }
        c = { type: "ask", question: missingQuestion(c) };
      }
      if (c.type === "ask") {
        if (!voice.recipe) {
          say("Ask me that in cook mode.");
          return false;
        }
        setThinking(true);
        void askNex(voice.recipe, 0, [{ role: "user", content: c.question }], "voice").then(({ reply }) => {
          setThinking(false);
          say(reply);
        });
        return false;
      }
      if (c.type === "goto" && voice.recipe) {
        const stage = c.stage ?? "cook"; // a step number means cooking
        if (stage === voice.stage) {
          say("You're already here.");
          return false;
        }
        const href = stage === "overview" ? `/r/${voice.recipe.id}` : stage === "cook" ? `/r/${voice.recipe.id}/cook?go=1` : `/r/${voice.recipe.id}/${stage}`;
        return go({ href, stage });
      }
      if (c.type === "whistle" || c.type === "video") {
        say(c.type === "whistle" ? "I'll count whistles in cook mode. Say start cooking when you're ready." : "The video plays step by step in cook mode.");
        return false;
      }
      if (c.type === "next" || c.type === "check" || c.type === "checkAll") return go(voice.next); // "done" with nothing to tick → move on
      if (c.type === "back") return go(voice.back);
      if (c.type === "repeat") say(voice.text);
      else if (c.type === "stopListening") prefs.set({ handsFree: false });
      else if (c.type === "scroll") scrollPage(c.dir);
      else if (c.type === "units") {
        prefs.set({ measure: c.system });
        say(c.system === "metric" ? "Showing grams and millilitres." : c.system === "us" ? "Showing cups and spoons." : "Showing katori and chammach.");
      } else if (c.type === "setting") {
        prefs.set({ [c.key]: c.value });
        if (c.key === "voiceOn" && !c.value) stopSpeaking();
        else say(c.key === "talkLess" ? (c.value ? "Okay, I'll keep it short." : "Okay, I'll explain more.") : c.key === "simpleSteps" ? (c.value ? "Simple words it is." : "Showing the creator's exact words.") : "I'll read things aloud.");
      } else if (c.type !== "none") say("I can't do that here. Try next, back, or repeat.");
      return false;
  };
  // Hands-free: read the stage as the cook arrives.
  useEffect(() => {
    const t = setTimeout(() => {
      const handed = takeHandOver(); // the rest of a voice fix that moved us here
      if (handed) apply(handed);
      else if (usePrefs.getState().handsFree) say(voice.text);
    }, 400);
    return () => {
      clearTimeout(t);
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ui = (
    <div className="relative flex shrink-0 items-center gap-1.5 print:hidden">
      {speechSupported() && (
        <button
          className="chip max-sm:!min-w-0 max-sm:!px-2"
          aria-pressed={speaking}
          onClick={() => {
            if (speaking) {
              stopSpeaking();
              setSpeaking(false);
            } else say(voice.text);
          }}
        >
          <span aria-hidden>{speaking ? "⏹" : "🔊"}</span>
          <span className="sr-only sm:not-sr-only">{speaking ? "Stop" : "Listen"}</span>
        </button>
      )}
      {recognitionSupported() && (
        <button
          className="chip max-sm:!min-w-0 max-sm:!px-2"
          data-tour="stage-mic"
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
      {/* What nex is hearing / just did: one slim bar docked at the bottom, so it never covers a button. */}
      {prefs.handsFree && listener.state !== "off" && (
        <div
          className="card fixed bottom-24 left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 !rounded-full px-4 py-1.5 text-sm shadow-lg lg:bottom-3"
          aria-live="polite"
        >
          <p className="min-w-0 truncate">
            {thinking ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-primary" role="status">
                <span className="thinking-dots" aria-hidden>
                  <i />
                  <i />
                  <i />
                </span>
                Thinking…
              </span>
            ) : listener.state === "idle" ? (
              <button className="font-semibold text-primary underline" onClick={listener.resume}>
                Paused — tap to listen
              </button>
            ) : listener.state === "denied" ? (
              <span className="font-semibold text-chilli">Microphone blocked — allow it in the browser.</span>
            ) : (
              <span className="font-semibold text-leaf">
                <span aria-hidden>● </span>
                {listener.interim ? (
                  <span className="text-foreground">&ldquo;{listener.interim}…&rdquo;</span>
                ) : listener.work ? (
                  "Hearing you…"
                ) : listener.heard ? (
                  <span className="text-foreground">&ldquo;{joined ?? listener.heard}&rdquo;</span>
                ) : lastSaid ? (
                  <span className="font-normal text-foreground">nex: {lastSaid}</span>
                ) : (
                  "Listening"
                )}
              </span>
            )}
          </p>
          <MicPicker compact className="max-sm:!hidden" />
        </div>
      )}
    </div>
  );
  // Listen / Hands-free live in the top bar (the slot NavBar leaves for them); inline if there is none.
  return navSlot ? createPortal(ui, navSlot) : ui;
}

/** Page frame for a stage: generous whitespace, stage bar (+ voice) on top, Back/Next at the bottom. */
export function StageFrame({ id, current, onGo, children, footer, voice }: { id: string; current: RecipeStage; onGo?: (s: RecipeStage) => void; children: React.ReactNode; footer: React.ReactElement<StageFooterProps>; voice?: StageVoiceProps }) {
  const { back, next, onNext, onBack } = footer.props;
  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col px-4 pb-44 pt-4 sm:px-6 lg:h-full lg:px-8 lg:pb-4 lg:pt-4">
      {/* One row on wide screens: ← Back · stages · voice · Next → (keeps the page free of scrolling). */}
      <div className="flex items-center gap-3">
        {back && (
          <Link href={back.href} onClick={onBack} className="btn btn-ghost btn-sm hidden shrink-0 !px-3 lg:inline-flex print:hidden" aria-label={`Back to ${back.label}`} title={`Back to ${back.label}`}>←</Link>
        )}
        <div className="min-w-0 flex-1">
          <StageNav id={id} current={current} onGo={onGo} />
        </div>
        {voice && <StageVoice voice={voice} onGo={onGo} />}
        <Link href={next.href} onClick={onNext} data-tour={next.tour} className="btn btn-primary hidden shrink-0 lg:inline-flex print:hidden">
          {next.label} →
        </Link>
      </div>
      <div className="mt-5 flex-1 lg:relative lg:mt-5 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">{children}</div>
      {footer}
    </div>
  );
}
