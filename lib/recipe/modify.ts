/** Applies a modifier diff to a COPY of the recipe. The creator's original is never overwritten. */
import type { ModifierOutput } from "@/lib/ai/prompts/modifier";
import { findGlossary } from "@/lib/glossary";
import { normaliseQuantity } from "@/lib/units";
import { computeDiet } from "./diet";
import type { Recipe } from "@/lib/types";

export interface ModifiedRecipe {
  recipe: Recipe;
  summary: string;
  notes: string[];
  possible: boolean;
}

export function applyModifier(original: Recipe, modId: string, diff: ModifierOutput): ModifiedRecipe {
  if (!diff.possible) return { recipe: original, summary: diff.summary, notes: diff.notes, possible: false };
  const r: Recipe = structuredClone(original);
  let added = 0;
  for (const c of diff.ingredientChanges) {
    if (c.action === "keep") continue;
    if (c.action === "add") {
      if (!c.newName) continue;
      const g = findGlossary(c.newName);
      const n = normaliseQuantity({ qtyRaw: c.newQtyRaw, unitRaw: c.newUnitRaw, name: g?.canonical ?? c.newName, aiSource: "ai_estimated" });
      // "Add more carrot" when carrot is already there: one row with the extra on it, never two carrot rows.
      const key = (x: string | null | undefined) => (x ?? "").toLowerCase().replace(/\s+/g, " ").trim();
      const same = r.ingredients.find((i) => !i.removed && [key(i.canonical), key(i.nameEn), key(i.name)].some((k) => k && (k === key(g?.canonical) || k === key(c.newName) || k === key(g?.en))));
      if (same) {
        same.modifiedBy = modId;
        same.note = c.reason;
        if (n.qty != null && same.qty != null && (n.unit ?? null) === (same.unit ?? null)) {
          same.qty = same.qty + n.qty;
          same.qtyRange = null;
          same.grams = null;
          same.source = "ai_estimated";
        } else if (n.qty != null && same.qty == null) {
          same.qty = n.qty;
          same.unit = n.unit;
          same.source = "ai_estimated";
        } else if (c.newQtyRaw) same.note = `${c.reason}${c.reason ? " " : ""}(plus ${[c.newQtyRaw, c.newUnitRaw].filter(Boolean).join(" ")})`;
        continue;
      }
      r.ingredients.push({
        id: `m-${modId}-${++added}`, // unique even when versions are stacked
        name: c.newName,
        nameEn: g?.en ?? c.newName,
        nameHi: g?.hi ?? null,
        canonical: g?.canonical ?? c.newName.toLowerCase(),
        icon: g?.icon ?? null,
        qtyRaw: c.newQtyRaw,
        unitRaw: c.newUnitRaw,
        qty: n.qty,
        unit: n.unit,
        qtyRange: null,
        source: "ai_estimated",
        confidence: 0.6,
        note: c.reason,
        modifiedBy: modId,
      });
      continue;
    }
    const ing = r.ingredients.find((i) => i.id === c.ingredientId);
    if (!ing) continue;
    ing.modifiedBy = modId;
    ing.note = c.reason;
    if (c.action === "remove") {
      ing.removed = true;
      continue;
    }
    if (c.action === "replace" && c.newName) {
      const g = findGlossary(c.newName);
      ing.name = c.newName;
      ing.nameEn = g?.en ?? c.newName;
      ing.nameHi = g?.hi ?? null;
      ing.canonical = g?.canonical ?? c.newName.toLowerCase();
      ing.icon = g?.icon ?? ing.icon;
    }
    if (c.newQtyRaw || c.newUnitRaw) {
      const n = normaliseQuantity({ qtyRaw: c.newQtyRaw, unitRaw: c.newUnitRaw ?? ing.unitRaw, name: ing.canonical, aiSource: "ai_estimated" });
      if (n.qty != null) {
        ing.qty = n.qty;
        ing.unit = n.unit;
        ing.qtyRange = null;
        ing.grams = n.grams;
      }
    }
    ing.source = "ai_estimated";
  }
  for (const sc of diff.stepChanges) {
    const st = r.steps.find((s) => s.idx === sc.idx);
    if (st && sc.newText.trim()) {
      st.text = sc.newText.trim();
      st.eli5Text = null;
      st.modifiedBy = modId;
    }
  }
  r.ingredients = r.ingredients.filter((i) => !i.removed);
  const diet = computeDiet(r.ingredients);
  r.dietTags = diet.dietTags;
  r.allergens = diet.allergens;
  const notes = [...diff.notes];
  // Deterministic check: the AI can't claim a modifier worked if the ingredients say otherwise.
  if (modId === "vrat" && !diet.dietTags.includes("vrat")) notes.unshift("Some ingredients may still not suit every family's vrat — please check.");
  if (modId === "jain" && !diet.dietTags.includes("jain")) notes.unshift("Some ingredients may still not be Jain — please check.");
  if (modId === "no_onion_garlic" && !diet.dietTags.includes("no-onion-garlic")) notes.unshift("Onion or garlic may still be in here — please check.");
  return { recipe: r, summary: diff.summary, notes, possible: true };
}
