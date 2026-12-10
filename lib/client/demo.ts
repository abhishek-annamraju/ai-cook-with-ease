"use client";
import { useSyncExternalStore } from "react";
import { DEMO_IDS, demoRecipeById } from "@/lib/demo";
import { useLibrary } from "./library";
import { usePrefs } from "./prefs";
import type { ExtractBody } from "./extract";
import type { StreamEvent } from "@/lib/types";

/**
 * Demo mode: a pre-loaded notebook (4 sample recipes, ratings, notes, a streak, one recipe half-cooked) and
 * imports that play the real progress flow without calling any AI. Everything stays on this device.
 */

const FLAG = "gk-demo";
const DAYS = "gk-demo-days";
const EVT = "gk-demo-change";

export const isDemoMode = () => typeof window !== "undefined" && localStorage.getItem(FLAG) === "1";

const subscribe = (cb: () => void) => {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", cb);
  };
};
export const useDemo = () => useSyncExternalStore(subscribe, isDemoMode, () => false);

const day = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return d.toISOString().slice(0, 10);
};

export function startDemo() {
  const lib = useLibrary.getState();
  for (const id of DEMO_IDS) lib.remember(demoRecipeById(id)!);
  const now = Date.now();
  const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
  const seededDays = [day(1), day(2), day(3)];
  useLibrary.setState((s) => {
    const items = { ...s.items };
    const patch = (id: string, p: Partial<(typeof items)[string]>) => (items[id] = { ...items[id], ...p });
    patch("demo", { saved: true, customName: "Sunday dal", rating: 5, cookedCount: 3, lastCookedAt: iso(2 * 864e5), notes: "Extra garlic for Papa.", savedAt: iso(10 * 864e5) });
    patch("demo-poha", { saved: true, rating: 4, cookedCount: 1, lastCookedAt: iso(864e5), savedAt: iso(6 * 864e5) });
    patch("demo-chai", { saved: true, rating: null, savedAt: iso(3 * 864e5) });
    patch("demo-paneer", { saved: false, savedAt: iso(3_600_000) });
    return {
      items,
      cookDays: [...new Set([...s.cookDays, ...seededDays])].sort(),
      // Poha was left half-way an hour ago → shows "Still cooking" and the welcome-back recap.
      progress: { ...s.progress, "demo-poha": { stepIdx: 2, checked: [], servings: null, modifiers: [], updatedAt: now - 3_600_000 } },
    };
  });
  localStorage.setItem(DAYS, JSON.stringify(seededDays));
  localStorage.setItem(FLAG, "1");
  usePrefs.getState().set({ onboarded: true });
  window.dispatchEvent(new Event(EVT));
}

export function exitDemo() {
  const seeded: string[] = JSON.parse(localStorage.getItem(DAYS) ?? "[]");
  useLibrary.setState((s) => {
    const items = { ...s.items };
    const progress = { ...s.progress };
    for (const id of DEMO_IDS) {
      delete items[id];
      delete progress[id];
    }
    return { items, progress, cookDays: s.cookDays.filter((d) => !seeded.includes(d)) };
  });
  for (const k of Object.keys(localStorage)) if (/^gk-(active|hi)-demo/.test(k)) localStorage.removeItem(k);
  localStorage.removeItem(DAYS);
  localStorage.removeItem(FLAG);
  window.dispatchEvent(new Event(EVT));
}

/** Sample links for the import box in demo mode (valid YouTube-style ids; never fetched). */
export const DEMO_LINKS = [
  { label: "🍲 A recipe video", url: "https://youtu.be/demoDal0001" },
  { label: "🥣 Poha video", url: "https://youtu.be/demoPoha001" },
  { label: "🧀 Unclear video", url: "https://youtu.be/demoPaneer1" },
  { label: "🎥 A food vlog", url: "https://youtu.be/demoVlog001" },
];

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      rej(new DOMException("aborted", "AbortError"));
    });
  });

/** Plays the import flow with sample results (same events as /api/extract). */
export async function simulateExtract(body: ExtractBody, onEvent: (e: StreamEvent) => void, signal?: AbortSignal) {
  const b = body as Record<string, unknown>;
  const said = String(b.url ?? b.text ?? "").toLowerCase();
  const say = async (stage: string, message: string) => {
    onEvent({ type: "progress", stage, message });
    await wait(650, signal);
  };
  try {
    if (b.retry) {
      await say("video", "Watching it again, more carefully…");
      onEvent({ type: "error", code: "ai_down", message: "In demo mode I can't re-watch videos.", hint: "In the live app this re-reads the video in more detail." });
      return;
    }
    if (/instagram/.test(said)) {
      onEvent({ type: "error", code: "instagram_soon", message: "Instagram is coming soon!", hint: "For now, paste the reel's caption with the creator's handle." });
      return;
    }
    await say("cache", "Let me check my recipe book…");
    await say("gate", "Is this really a recipe? Let me see…");
    if (/vlog|review|unboxing|tour|haul/.test(said)) {
      onEvent({ type: "error", code: "not_cooking", message: "This looks like a food video, but nobody's cooking a recipe in it.", hint: "(A food vlog.) Paste a recipe video and I'll write it down for you." });
      return;
    }
    const id = /paneer/.test(said) ? "demo-paneer" : /poha/.test(said) ? "demo-poha" : /chai|tea/.test(said) ? "demo-chai" : "demo";
    await say("captions", id === "demo-paneer" ? "No clear narration — reading the captions only…" : "Reading the captions and description…");
    await say("extract", "Writing down every amount exactly as said…");
    await say("enrich", "Making the steps simple and finding the tadka order…");
    const recipe = demoRecipeById(id)!;
    onEvent({ type: "done", recipe, cached: false, lowConfidence: id === "demo-paneer" });
  } catch {
    /* aborted */
  }
}
