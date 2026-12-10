"use client";
import { formatQty } from "@/lib/units";
import type { VoiceCommand } from "@/lib/voice";
import type { RecipeFlow } from "./useRecipeFlow";

/** Servings by voice, on any stage: "serves 6", "make it for 4", "double it", "half". Returns true when handled. */
export function servingsCommand(c: VoiceCommand, f: RecipeFlow, say: (t: string) => void): boolean {
  const base = f.original?.servings ?? null;
  if (c.type === "servings") {
    if (base) {
      f.setServings(c.n);
      say(`Okay, for ${c.n}. I've changed all the amounts.`);
    } else {
      f.setMult(c.n);
      say(`The recipe didn't say how many it serves, so I've made it ${c.n} times the amount.`);
    }
    return true;
  }
  if (c.type === "scale") {
    if (base) f.setServings(Math.max(1, Math.round(base * c.factor)));
    else f.setMult(c.factor);
    say(c.factor === 0.5 ? "Okay, half the amounts." : `Okay, ${formatQty(c.factor)} times the amounts.`);
    return true;
  }
  return false;
}

/** Loose match for spoken words against a task ("chopping" ↔ "Chop and cut"). */
export function looselyMatches(query: string, text: string): boolean {
  const t = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .some((w) => t.includes(w.slice(0, Math.min(4, w.length))));
}
