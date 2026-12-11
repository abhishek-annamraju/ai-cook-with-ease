"use client";
import { useLibrary } from "./library";
import { usePrefs } from "./prefs";
import type { Swap } from "@/lib/recipe/swaps";
import type { Ingredient, Recipe } from "@/lib/types";

/** Asks nex for a swap ("I don't have hing") and saves it, so the ingredient list and cook mode follow. */
export async function askSwap(recipe: Recipe, ing: Ingredient, said?: string): Promise<{ reply: string; swap: Swap | null }> {
  try {
    const r = await fetch("/api/swap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ recipeId: recipe.id, recipe, ingredientId: ing.id, said: said ?? "", language: usePrefs.getState().language }),
    });
    const j = (await r.json()) as { action?: string; to?: string | null; qtyRaw?: string | null; note?: string | null; reply?: string };
    const from = ing.swap?.from ?? ing.name;
    const swap: Swap | null =
      j.action === "replace" && j.to ? { from, to: j.to, qtyRaw: j.qtyRaw ?? null, note: j.note ?? null } : j.action === "skip" ? { from, skipped: true, note: j.note ?? null } : null;
    if (swap) saveSwap(recipe.id, ing.id, swap);
    return { reply: j.reply || "Let me think about that one.", swap };
  } catch {
    return { reply: "I couldn't work out a swap just now — try asking me again.", swap: null };
  }
}

/** Saves (or with null, undoes) a swap for one ingredient of one recipe, on this device. */
export function saveSwap(recipeId: string, ingId: string, swap: Swap | null) {
  const lib = useLibrary.getState();
  const swaps = { ...(lib.progress[recipeId]?.swaps ?? {}) };
  if (swap) swaps[ingId] = swap;
  else delete swaps[ingId];
  lib.setProgress(recipeId, { swaps });
}
