"use client";
import { useCallback, useMemo, useState } from "react";
import { useHydrated } from "@/lib/client/useHydrated";
import { useLibrary, type RecipeStage } from "@/lib/client/library";
import { usePrefs } from "@/lib/client/prefs";
import { loadActive, saveActive, useRecipe, useEnglishView } from "@/lib/client/useRecipe";
import { scaleFactor } from "@/lib/units";
import { applySwaps } from "@/lib/recipe/swaps";
import type { Recipe } from "@/lib/types";

export type ActiveVersion = NonNullable<ReturnType<typeof loadActive>>;

/**
 * Everything the four recipe stages share, kept on the device so the cook can move between
 * stages (or leave and come back) without losing their place: personal version, servings, ticks, stage.
 */
export function useRecipeFlow(id: string, initial: Recipe | null) {
  const { recipe: original, status } = useRecipe(id, initial);
  const hydrated = useHydrated();
  const prefs = usePrefs();
  const progress = useLibrary((s) => s.progress[id]);
  const saved = useLibrary((s) => s.items[id]);
  const setProgress = useLibrary((s) => s.setProgress);

  const [activeState, setActiveState] = useState<ActiveVersion | null | undefined>(undefined);
  const storedActive = useMemo(() => (hydrated ? loadActive(id) : null), [hydrated, id]);
  const active = activeState === undefined ? storedActive : activeState;
  const activeView = useEnglishView(active?.recipe ?? null, prefs.language === "en");
  // "I don't have hing" → the swap nex suggested shows everywhere (undoable; the creator's recipe is untouched).
  const recipe = useMemo(() => {
    const r = activeView ?? original;
    return r ? applySwaps(r, progress?.swaps) : r;
  }, [activeView, original, progress?.swaps]);

  const servings = progress?.servings ?? original?.servings ?? null;
  const mult = progress?.mult ?? 1;
  const factor = original?.servings && servings ? scaleFactor(original.servings, servings) : mult;
  const checked = useMemo(() => new Set(progress?.checked ?? []), [progress?.checked]);
  const prepDone = useMemo(() => new Set(progress?.prepDone ?? []), [progress?.prepDone]);

  const setActive = useCallback(
    (v: ActiveVersion | null) => {
      setActiveState(v);
      saveActive(id, v);
      setProgress(id, { modifiers: v ? v.mod.split("+") : [] });
    },
    [id, setProgress],
  );
  const setServings = useCallback((n: number) => setProgress(id, { servings: Math.max(1, Math.min(50, n)) }), [id, setProgress]);
  const setMult = useCallback((m: number) => setProgress(id, { mult: m }), [id, setProgress]);
  const toggleCheck = useCallback(
    (ingId: string) => {
      const next = new Set(checked);
      if (next.has(ingId)) next.delete(ingId);
      else next.add(ingId);
      setProgress(id, { checked: [...next] });
    },
    [checked, id, setProgress],
  );
  const setAllChecked = useCallback((ids: string[]) => setProgress(id, { checked: ids }), [id, setProgress]);
  const togglePrep = useCallback(
    (taskId: string) => {
      const next = new Set(prepDone);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      setProgress(id, { prepDone: [...next] });
    },
    [prepDone, id, setProgress],
  );
  /** Tick several prep tasks at once (one update: toggling one by one would overwrite each other). */
  const setPrepDone = useCallback((ids: string[]) => setProgress(id, { prepDone: ids }), [id, setProgress]);
  /** Remember the stage the cook is moving to (for "continue where you left off"). */
  const markStage = useCallback((stage: RecipeStage) => setProgress(id, { stage }), [id, setProgress]);

  return {
    id, hydrated, status, original, recipe, prefs, progress, saved, active, setActive,
    servings, setServings, mult, setMult, factor, checked, toggleCheck, setAllChecked, prepDone, togglePrep, setPrepDone, markStage,
  };
}

export type RecipeFlow = ReturnType<typeof useRecipeFlow>;
