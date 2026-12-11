"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Recipe } from "@/lib/types";

/** The user's own kitchen notebook, on this device (no account needed in v0.1). */
export interface SavedRecipe {
  recipe: Recipe;
  customName: string | null;
  notes: string;
  rating: number | null;
  cookedCount: number;
  lastCookedAt: string | null;
  savedAt: string;
  saved: boolean; // false = just recently viewed
  cookedPhoto?: string | null; // small data URL, stays on device
}

export type RecipeStage = "overview" | "ingredients" | "prep" | "cook";

export interface CookProgress {
  stepIdx: number;
  checked: string[]; // gathered ingredient ids
  servings: number | null;
  updatedAt: number;
  modifiers: string[];
  stage?: RecipeStage; // last stage the cook moved to (for "continue where you left off")
  mult?: number; // ×½ / ×2 when the recipe doesn't say how many it serves
  prepDone?: string[]; // ticked preparation tasks
  swaps?: Record<string, import("@/lib/recipe/swaps").Swap>; // "I don't have hing" → what they use instead (or skip)
}

/** Where "continue" should take the cook. */
export function resumeHref(id: string, p: CookProgress | undefined): string {
  if (!p) return `/r/${id}`;
  if (p.stage === "cook" || p.stepIdx > 0) return `/r/${id}/cook`;
  if (p.stage === "prep") return `/r/${id}/prep`;
  if (p.stage === "ingredients") return `/r/${id}/ingredients`;
  return `/r/${id}`;
}

interface LibraryState {
  items: Record<string, SavedRecipe>;
  progress: Record<string, CookProgress>;
  cookDays: string[]; // yyyy-mm-dd, for streaks
  remember: (r: Recipe) => void;
  save: (id: string, saved: boolean) => void;
  rename: (id: string, name: string) => void;
  setNotes: (id: string, notes: string) => void;
  rate: (id: string, rating: number) => void;
  markCooked: (id: string, photo?: string | null) => void;
  setProgress: (id: string, p: Partial<CookProgress>) => void;
  clearProgress: (id: string) => void;
  remove: (id: string) => void;
  wipe: () => void;
}

const today = () => new Date().toISOString().slice(0, 10);

export const useLibrary = create<LibraryState>()(
  persist(
    (set) => ({
      items: {},
      progress: {},
      cookDays: [],
      remember: (r) =>
        set((s) => {
          const prev = s.items[r.id];
          const items = { ...s.items, [r.id]: prev ? { ...prev, recipe: r } : { recipe: r, customName: null, notes: "", rating: null, cookedCount: 0, lastCookedAt: null, savedAt: new Date().toISOString(), saved: false } };
          // keep at most 60 unsaved "recent" recipes
          const recent = Object.values(items).filter((x) => !x.saved).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
          for (const old of recent.slice(60)) delete items[old.recipe.id];
          return { items };
        }),
      save: (id, saved) => set((s) => (s.items[id] ? { items: { ...s.items, [id]: { ...s.items[id], saved } } } : s)),
      rename: (id, name) => set((s) => (s.items[id] ? { items: { ...s.items, [id]: { ...s.items[id], customName: name.trim() || null, saved: true } } } : s)),
      setNotes: (id, notes) => set((s) => (s.items[id] ? { items: { ...s.items, [id]: { ...s.items[id], notes } } } : s)),
      rate: (id, rating) => set((s) => (s.items[id] ? { items: { ...s.items, [id]: { ...s.items[id], rating } } } : s)),
      markCooked: (id, photo) =>
        set((s) => {
          if (!s.items[id]) return s;
          const days = s.cookDays.includes(today()) ? s.cookDays : [...s.cookDays, today()].slice(-400);
          return {
            cookDays: days,
            items: { ...s.items, [id]: { ...s.items[id], saved: true, cookedCount: s.items[id].cookedCount + 1, lastCookedAt: new Date().toISOString(), cookedPhoto: photo ?? s.items[id].cookedPhoto ?? null } },
          };
        }),
      setProgress: (id, p) =>
        set((s) => ({ progress: { ...s.progress, [id]: { ...{ stepIdx: 0, checked: [] as string[], servings: null, modifiers: [] as string[] }, ...s.progress[id], ...p, updatedAt: Date.now() } } })),
      clearProgress: (id) => set((s) => { const progress = { ...s.progress }; delete progress[id]; return { progress }; }),
      remove: (id) => set((s) => { const items = { ...s.items }; delete items[id]; return { items }; }),
      wipe: () => set({ items: {}, progress: {}, cookDays: [] }),
    }),
    { name: "gk-library", version: 1 },
  ),
);

/** Current streak in days (cooked today or yesterday keeps it alive). */
export function streak(days: string[]): number {
  const set = new Set(days);
  let n = 0;
  const d = new Date();
  if (!set.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
  while (set.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
