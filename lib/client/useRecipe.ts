"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLibrary } from "./library";
import { usePrefs } from "./prefs";
import { needsTranslation, toEnglish, type EnglishMap } from "@/lib/recipe/english";
import type { Recipe } from "@/lib/types";

/* ---------- the English view (default language): free word map + a one-time AI translation, cached ---------- */
const englishCache = new Map<string, EnglishMap>();
const englishAsked = new Set<string>();
const englishSubs = new Set<() => void>();
const readCache = (id: string): EnglishMap | null => {
  if (englishCache.has(id)) return englishCache.get(id)!;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(`gk-en-${id}`) : null;
    if (raw) englishCache.set(id, JSON.parse(raw));
  } catch {
    /* ignore */
  }
  return englishCache.get(id) ?? null;
};
const EMPTY: EnglishMap = {};

/** Shows a recipe in English: names, amounts, prep, and any Hinglish steps (translated once, then cached). */
export function useEnglishView(recipe: Recipe | null, on: boolean): Recipe | null {
  const id = recipe?.id ?? "";
  const cached = useSyncExternalStore(
    (cb) => {
      englishSubs.add(cb);
      return () => englishSubs.delete(cb);
    },
    () => (id ? readCache(id) : null) ?? EMPTY,
    () => EMPTY,
  );
  useEffect(() => {
    if (!on || !recipe || englishAsked.has(recipe.id)) return;
    const have = { ...(recipe.english ?? {}), ...(readCache(recipe.id) ?? {}) };
    if (!needsTranslation(recipe).some((x) => !have[x.key])) return;
    englishAsked.add(recipe.id);
    void fetch("/api/translate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ recipeId: recipe.id, recipe, to: "en" }),
    })
      .then((r) => r.json())
      .then((j: { english?: EnglishMap }) => {
        if (!j.english) return;
        englishCache.set(recipe.id, j.english);
        try {
          localStorage.setItem(`gk-en-${recipe.id}`, JSON.stringify(j.english));
        } catch {
          /* storage full: fine, it is cached on the server too */
        }
        englishSubs.forEach((f) => f());
      })
      .catch(() => undefined);
  }, [on, recipe]);
  return useMemo(() => (recipe && on ? toEnglish(recipe, { ...(recipe.english ?? {}), ...cached }) : recipe), [recipe, on, cached]);
}

export type RecipeStatus = "loading" | "ready" | "missing";

/**
 * Loads a recipe: server-rendered copy → device library → global cache API. Shown in English when that's the
 * language (the default); the Hindi helper page passes english: false.
 */
export function useRecipe(id: string, initial: Recipe | null, opts: { english?: boolean } = {}) {
  const english = usePrefs((s) => s.language) === "en" && opts.english !== false;
  const local = useLibrary((s) => s.items[id]?.recipe ?? null);
  const remember = useLibrary((s) => s.remember);
  const [fetched, setFetched] = useState<Recipe | null>(null);
  const [status, setStatus] = useState<RecipeStatus>(initial ? "ready" : "loading");
  const raw = initial ?? local ?? fetched;
  const recipe = useEnglishView(raw, english);

  useEffect(() => {
    if (initial) {
      remember(initial);
      return;
    }
    if (local) return;
    let cancelled = false;
    // Wait a tick for the persisted store to hydrate before asking the server.
    const t = setTimeout(async () => {
      if (useLibrary.getState().items[id]) return setStatus("ready");
      try {
        const r = await fetch(`/api/recipe/${encodeURIComponent(id)}`);
        if (!r.ok) throw new Error();
        const j = await r.json();
        if (!cancelled) {
          setFetched(j.recipe);
          remember(j.recipe);
          setStatus("ready");
        }
      } catch {
        if (!cancelled) setStatus("missing");
      }
    }, 60);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return { recipe, status: recipe ? "ready" : status } as const;
}

/** The working copy after a personal modifier (shared between card and cook mode). Original stays untouched. */
export function loadActive(id: string): { recipe: Recipe; mod: string; summary: string; notes: string[]; custom?: string | null } | null {
  try {
    const raw = localStorage.getItem(`gk-active-${id}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveActive(id: string, v: { recipe: Recipe; mod: string; summary: string; notes: string[]; custom?: string | null } | null) {
  try {
    if (v) localStorage.setItem(`gk-active-${id}`, JSON.stringify(v));
    else localStorage.removeItem(`gk-active-${id}`);
  } catch {
    /* storage full — fine */
  }
}
