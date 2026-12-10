/**
 * "Before the flame goes on": turns a recipe into a short preparation checklist
 * (start-ahead jobs, equipment, chopping, measuring spices, the tadka line-up). Pure and testable.
 */
import type { Ingredient, Recipe } from "@/lib/types";

export interface PrepTask {
  id: string;
  kind: "ahead" | "equipment" | "chop" | "measure" | "arrange";
  icon: string;
  title: string;
  items: Array<{ text: string; ingredientId?: string }>;
  timerSec?: number | null;
}

const CUT = /chop|slice|dice|grat|crush|mince|julienne|cube|peel|kat[aeiī]|bareek|kutt?a|kootk|paste|pound|shred|wash/i;
const SPICE_UNITS = new Set(["tsp", "chutki", "pinch", "chammach"]);
const LIQUID = /water|milk|oil|ghee|butter|cream|curd|yogurt|stock|juice/i;

export function derivePrep(r: Recipe): PrepTask[] {
  const ings = r.ingredients.filter((i) => !i.removed);
  const tasks: PrepTask[] = [];

  // 1. Start-ahead jobs (soaking, marinating) — with a timer when a step gives the time.
  r.prepAhead.forEach((text, n) => {
    const verb = text.toLowerCase().match(/^(\w+)/)?.[1] ?? "";
    const step = r.steps.find((s) => s.prepAhead === text) ?? r.steps.find((s) => s.timerSec && verb.length > 2 && s.text.toLowerCase().includes(verb));
    tasks.push({ id: `ahead-${n}`, kind: "ahead", icon: "⏰", title: text, items: [], timerSec: step?.timerSec ?? null });
  });

  // 2. Equipment.
  if (r.equipment.length) tasks.push({ id: "equipment", kind: "equipment", icon: "🍳", title: "Keep these ready", items: r.equipment.map((e) => ({ text: e })) });

  // 3. Chopping and cutting.
  const cut = ings.filter((i) => i.prep && CUT.test(i.prep));
  if (cut.length) tasks.push({ id: "chop", kind: "chop", icon: "🔪", title: "Chop and cut", items: cut.map((i) => ({ text: `${i.name} — ${i.prep}`, ingredientId: i.id })) });

  // 4. Small spice measures into katoris (fast-moving steps leave no time to measure).
  const tadkaIds = new Set((r.tadka ?? []).map((t) => t.ingredientId).filter(Boolean));
  const spices = ings.filter((i) => !tadkaIds.has(i.id) && !LIQUID.test(i.nameEn) && i.qty != null && i.unit != null && SPICE_UNITS.has(i.unit));
  if (spices.length >= 2) tasks.push({ id: "measure", kind: "measure", icon: "🥄", title: "Measure the spices into small bowls", items: spices.map((i) => ({ text: i.name, ingredientId: i.id })) });

  // 5. Tadka line-up, in order — hot oil waits for no one.
  if (r.tadka && r.tadka.length > 1) {
    tasks.push({ id: "tadka", kind: "arrange", icon: "🔥", title: "Line up the tadka, in this order", items: r.tadka.map((t) => ({ text: `${t.name} — ${t.cue}`, ingredientId: t.ingredientId ?? undefined })) });
  }
  return tasks;
}

/** Ingredients (by id) that the cook should have prepped — for showing "prepped" hints later. */
export const preppedIngredientIds = (tasks: PrepTask[]): Set<string> => new Set(tasks.flatMap((t) => t.items.map((i) => i.ingredientId).filter((x): x is string => Boolean(x))));

export type { Ingredient };
