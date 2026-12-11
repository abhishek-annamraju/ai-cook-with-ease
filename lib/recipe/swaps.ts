/**
 * "I don't have hing": nex suggests a swap (or says skip it), and the recipe on screen follows: the ingredient
 * row, the cook-mode chips and the step text nex reads all show what the cook is actually using. Kept per
 * recipe on the device (progress.swaps) and undoable; the creator's recipe is never changed. Pure.
 */
import { normaliseQuantity } from "@/lib/units";
import type { Recipe } from "@/lib/types";

export interface Swap {
  from: string; // what the recipe said ("hing")
  to?: string | null; // what to use instead ("a pinch of garlic powder"); null when skipped
  qtyRaw?: string | null; // "1 tsp"
  note?: string | null; // why / how ("adds a similar savoury note")
  skipped?: boolean;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function applySwaps(r: Recipe, swaps: Record<string, Swap> | undefined | null): Recipe {
  if (!swaps || !Object.keys(swaps).length) return r;
  const renames: Array<[RegExp, string]> = [];
  const ingredients = r.ingredients.map((i) => {
    const s = swaps[i.id];
    if (!s) return i;
    if (s.skipped) {
      return { ...i, swap: s, note: s.note ?? i.note };
    }
    const to = (s.to ?? "").trim();
    if (!to) return i;
    for (const old of [i.name, i.nameSaid, i.nameEn].filter((x): x is string => Boolean(x && x.length > 2))) renames.push([new RegExp(`\\b${esc(old)}\\b`, "gi"), to]);
    const n = s.qtyRaw ? normaliseQuantity({ qtyRaw: s.qtyRaw, unitRaw: null, name: to, aiSource: "ai_estimated" }) : null;
    return {
      ...i,
      swap: s,
      name: to,
      nameEn: to,
      nameSaid: null,
      nameHi: null,
      prep: null,
      qtyRaw: s.qtyRaw ?? i.qtyRaw,
      unitRaw: s.qtyRaw ? null : i.unitRaw,
      qty: n?.qty ?? (s.qtyRaw ? null : i.qty),
      unit: n?.unit ?? (s.qtyRaw ? null : i.unit),
      qtyRange: null,
      source: "ai_estimated" as const,
      note: s.note ?? i.note,
    };
  });
  const rename = (t?: string | null) => (t ? renames.reduce((acc, [re, to]) => acc.replace(re, to), t) : t);
  return {
    ...r,
    ingredients,
    // Step wording rarely matches the ingredient's name ("dry red chillies"), so steps that use a swapped
    // ingredient get a plain note nex also reads out, after any direct renames.
    steps: r.steps.map((s) => {
      const notes = s.ingredientIds
        .map((id) => swaps[id])
        .filter((x): x is Swap => Boolean(x))
        .map((x) => (x.skipped ? `Skip the ${x.from}.` : `Use ${x.to} instead of ${x.from}.`));
      const add = (t: string) => (notes.length ? `${t.replace(/\s+$/, "")} (${notes.join(" ")})` : t);
      return { ...s, text: add(rename(s.text) ?? s.text), eli5Text: s.eli5Text ? add(rename(s.eli5Text) ?? s.eli5Text) : null };
    }),
    tadka: r.tadka?.map((t) => (t.ingredientId && swaps[t.ingredientId] && !swaps[t.ingredientId].skipped ? { ...t, name: swaps[t.ingredientId].to ?? t.name } : t)),
  };
}
