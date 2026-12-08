"use client";
import { useEffect, useState } from "react";
import { useLibrary } from "./library";
import type { Recipe } from "@/lib/types";

export type RecipeStatus = "loading" | "ready" | "missing";

/** Loads a recipe: server-rendered copy → device library → global cache API. */
export function useRecipe(id: string, initial: Recipe | null) {
  const local = useLibrary((s) => s.items[id]?.recipe ?? null);
  const remember = useLibrary((s) => s.remember);
  const [fetched, setFetched] = useState<Recipe | null>(null);
  const [status, setStatus] = useState<RecipeStatus>(initial ? "ready" : "loading");
  const recipe = initial ?? local ?? fetched;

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
export function loadActive(id: string): { recipe: Recipe; mod: string; summary: string; notes: string[] } | null {
  try {
    const raw = localStorage.getItem(`gk-active-${id}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveActive(id: string, v: { recipe: Recipe; mod: string; summary: string; notes: string[] } | null) {
  try {
    if (v) localStorage.setItem(`gk-active-${id}`, JSON.stringify(v));
    else localStorage.removeItem(`gk-active-${id}`);
  } catch {
    /* storage full — fine */
  }
}
