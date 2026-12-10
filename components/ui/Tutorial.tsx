"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { usePrefs } from "@/lib/client/prefs";
import { useLibrary } from "@/lib/client/library";
import { DEMO_ID } from "@/lib/demo";
import { Nex, type NexMood } from "./Nex";

/**
 * Guided overlay tour over the real UI: dims the page, spotlights one element, points at it and
 * says what to do. Walks home → a built-in sample recipe → cook mode, filling in sample data.
 * Nothing is submitted, so the tour costs nothing.
 */

const SAMPLE_LINK = "https://youtu.be/your-recipe-video";

interface Step {
  path: string;
  target: string | null; // data-tour id; null = centred card
  mood: NexMood; // nex's pose for this tip
  title: string;
  body: string;
  fill?: string; // type this sample text into the target
  clickOnNext?: boolean; // press the target when moving on (e.g. "Let's cook")
}

const STEPS: Step[] = [
  { path: "/", target: "import-tabs", mood: "hello", title: "Start here", body: "Pick how to add a recipe: a link, text or a photo." },
  { path: "/", target: "url-input", mood: "explaining", title: "Paste the link", body: "Copy it from YouTube's Share button and paste it here.", fill: SAMPLE_LINK },
  { path: "/", target: "make-btn", mood: "ok", title: "Tap “Help me cook hands-free”", body: "I read the recipe in about 20 seconds. Let's open a sample instead." },
  { path: `/r/${DEMO_ID}`, target: "overview-facts", mood: "explaining", title: "1 · Overview", body: "Time, servings and diet at a glance. Then we go stage by stage." },
  { path: `/r/${DEMO_ID}`, target: "modifiers", mood: "cool", title: "Make it yours", body: "Less oil, vrat, Jain, no onion-garlic — one tap." },
  { path: `/r/${DEMO_ID}/ingredients`, target: "amount-legend", mood: "checklist", title: "2 · Ingredients", body: "✓ the cook said it · ≈ my guess · ? nobody said." },
  { path: `/r/${DEMO_ID}/ingredients`, target: "amount-estimate", mood: "tip", title: "Tap for proof", body: "See where any amount came from — or fix it." },
  { path: `/r/${DEMO_ID}/prep`, target: "prep-tasks", mood: "chopping", title: "3 · Prepare", body: "Soak, chop and line up the tadka before the flame goes on." },
  { path: `/r/${DEMO_ID}/prep`, target: "start-cooking", mood: "ready", title: "4 · Cook", body: "Then one step at a time, read aloud." },
  { path: `/r/${DEMO_ID}/cook`, target: "cook-begin", mood: "stepOne", title: "Begin", body: "I keep the screen on and read each step aloud.", clickOnNext: true },
  { path: `/r/${DEMO_ID}/cook`, target: "cook-next", mood: "cheer", title: "Next and back", body: "Messy hands? Tap with a knuckle, or just say “next”." },
  { path: `/r/${DEMO_ID}/cook`, target: "cook-mic", mood: "listening", title: "Hands-free", body: "Turn on and say “next”, “repeat”, “how much cumin?”" },
  { path: `/r/${DEMO_ID}/cook`, target: "cook-help", mood: "cheer", title: "Stuck?", body: "Ask nex anything, or tap Help if it's too salty or burning. Hands-free? Say “nex, …”." },
  { path: `/r/${DEMO_ID}/cook`, target: null, mood: "hello", title: "Last thing — about you", body: "So I talk to you right." },
];

const useTour = create<{ active: boolean; idx: number; set: (p: Partial<{ active: boolean; idx: number }>) => void }>()(
  persist((set) => ({ active: false, idx: 0, set: (p) => set(p) }), { name: "gk-tour", storage: createJSONStorage(() => sessionStorage) }),
);

export function openTutorial() {
  useLibrary.getState().clearProgress(DEMO_ID);
  useTour.getState().set({ active: true, idx: 0 });
}

/** Fill a field with sample text (ImportBox listens). */
function fillField(target: string, value: string) {
  window.dispatchEvent(new CustomEvent("gk-tour-fill", { detail: { target, value } }));
}

function findTarget(id: string): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)];
  return all.find((el) => el.getClientRects().length > 0) ?? null;
}

type Box = { top: number; left: number; width: number; height: number };

export function Tutorial() {
  const path = usePathname();
  const router = useRouter();
  const { active, idx, set } = useTour();
  const [box, setBox] = useState<Box | null>(null);
  const [missing, setMissing] = useState(false);
  const [card, setCard] = useState({ w: 340, h: 180 });
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = active ? STEPS[idx] : null;

  // First visit on the home page: start the tour.
  useEffect(() => {
    if (path !== "/") return;
    const t = setTimeout(() => {
      if (!usePrefs.getState().onboarded && !useTour.getState().active) openTutorial();
    }, 500);
    return () => clearTimeout(t);
  }, [path]);

  // Go to the step's page.
  useEffect(() => {
    if (step && path !== step.path) router.push(step.path);
  }, [step, path, router]);

  // Follow the target every frame (it may move, resize or appear late).
  useEffect(() => {
    if (!step || path !== step.path || !step.target) return;
    let raf = 0;
    let scrolled = false;
    const started = performance.now();
    const tick = () => {
      const el = findTarget(step.target!);
      if (el) {
        if (!scrolled) {
          el.scrollIntoView({ block: "center", inline: "nearest" });
          scrolled = true;
        }
        const r = el.getBoundingClientRect();
        setBox((b) => (b && b.top === r.top && b.left === r.left && b.width === r.width && b.height === r.height ? b : { top: r.top, left: r.left, width: r.width, height: r.height }));
        setMissing(false);
      } else if (performance.now() - started > 2500) {
        setMissing(true); // e.g. voice not supported in this browser: show the tip in the middle
        setBox(null);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setBox(null);
      setMissing(false);
    };
  }, [step, path]);

  // Type the sample text, letter by letter.
  useEffect(() => {
    if (!step?.fill || path !== step.path || !step.target) return;
    let n = 0;
    const text = step.fill;
    const iv = setInterval(() => {
      n++;
      fillField(step.target!, text.slice(0, n));
      if (n >= text.length) clearInterval(iv);
    }, 35);
    return () => clearInterval(iv);
  }, [step, path]);

  // Measure the card so it can be placed next to the target without going off-screen.
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e.target.getBoundingClientRect();
      setCard((c) => (Math.abs(r.width - c.w) > 1 || Math.abs(r.height - c.h) > 1 ? { w: r.width, h: r.height } : c));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [step, box === null]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (step) nextRef.current?.focus({ preventScroll: true });
  }, [step, box === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const end = useCallback(() => {
    fillField("url-input", "");
    usePrefs.getState().set({ onboarded: true });
    set({ active: false, idx: 0 });
  }, [set]);

  const go = useCallback(
    (d: 1 | -1) => {
      const s = STEPS[idx];
      if (d === 1 && s.clickOnNext && s.target) findTarget(s.target)?.click();
      if (d === 1 && idx === STEPS.length - 1) {
        end();
        router.push("/");
        return;
      }
      if (s.path === "/" && STEPS[idx + d]?.path !== "/") fillField("url-input", "");
      // Stepping back past "Begin" can't un-start cook mode, so jump back to the recipe page.
      const target = d === -1 && STEPS[idx].path.endsWith("/cook") && !STEPS[idx - 1]?.path.endsWith("/cook") ? idx - 1 : idx + d;
      set({ idx: Math.max(0, Math.min(STEPS.length - 1, target)) });
    },
    [idx, set, end, router],
  );

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") end();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft" && idx > 0) go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, idx, go, end]);

  if (!step || path !== step.path) return null;
  const centred = !step.target || missing;
  if (!centred && !box) return null; // waiting for the element

  // Place the card below the target, else above, else beside, else bottom-centre.
  const pad = 10;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" ? window.innerHeight : 768;
  let pos: React.CSSProperties;
  if (centred || !box) pos = { left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
  else {
    const left = Math.min(Math.max(12, box.left + box.width / 2 - card.w / 2), vw - card.w - 12);
    if (box.top + box.height + pad + card.h + 12 < vh) pos = { left, top: box.top + box.height + pad + 14 };
    else if (box.top - pad - card.h - 14 > 0) pos = { left, top: box.top - pad - card.h - 14 };
    else if (box.left + box.width + pad + card.w + 12 < vw) pos = { left: box.left + box.width + pad + 14, top: Math.max(12, Math.min(vh - card.h - 12, box.top)) };
    else pos = { left: Math.max(12, (vw - card.w) / 2), bottom: 12 };
  }
  const last = idx === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[60]" aria-live="polite">
      {/* Blocks the page during the tour; the spotlight's shadow does the dimming. */}
      <div className="absolute inset-0" aria-hidden onClick={(e) => e.stopPropagation()} />
      {centred || !box ? (
        <div className="absolute inset-0 bg-[rgb(40_26_18/0.6)]" aria-hidden />
      ) : (
        <>
          <div
            aria-hidden
            className="pointer-events-none absolute rounded-2xl outline outline-[3px] outline-offset-2 outline-[var(--haldi)] transition-all duration-200"
            style={{ top: box.top - pad, left: box.left - pad, width: box.width + pad * 2, height: box.height + pad * 2, boxShadow: "0 0 0 200vmax rgb(40 26 18 / 0.6)" }}
          />
          <span aria-hidden className="anim-bob pointer-events-none absolute text-4xl drop-shadow" style={{ top: box.top + box.height - 6, left: Math.min(vw - 48, box.left + Math.min(box.width - 20, 60)) }}>
            👆
          </span>
        </>
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        className="card absolute w-[min(22rem,calc(100vw-1.5rem))] space-y-3 p-4"
        style={pos}
      >
        <div className="flex items-start gap-3">
          <Nex mood={step.mood} seed={idx} size={64} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Tour · {idx + 1}/{STEPS.length}</p>
            <h2 id="tour-title" className="font-display text-lg font-bold leading-tight">{step.title}</h2>
            <p id="tour-body">{step.body}</p>
          </div>
        </div>
        {last && <AboutYou />}
        <div className="flex items-center justify-between gap-2 pt-1">
          <button className="text-sm font-semibold text-muted underline" onClick={end}>Skip tour</button>
          <div className="flex gap-2">
            {idx > 0 && <button className="btn btn-ghost btn-sm" onClick={() => go(-1)}>Back</button>}
            <button ref={nextRef} className="btn btn-primary btn-sm" onClick={() => go(1)}>
              {last ? "Done — let's cook!" : step.clickOnNext ? "Tap it →" : "Next →"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AboutYou() {
  const { ageBand, language, set } = usePrefs();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Your age">
        {([["young", "Under 35"], ["middle", "35–55"], ["older", "55+"]] as const).map(([id, label]) => (
          <button key={id} type="button" className="chip" aria-pressed={ageBand === id} onClick={() => set({ ageBand: id })}>{label}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Language">
        {([["hinglish", "Hinglish"], ["en", "English"], ["hi", "हिंदी"]] as const).map(([id, label]) => (
          <button key={id} type="button" className="chip" aria-pressed={language === id} onClick={() => set({ language: id })}>{label}</button>
        ))}
      </div>
    </div>
  );
}
