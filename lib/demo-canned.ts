/**
 * Demo mode: rule-based stand-ins for the AI features, used only for the built-in sample recipes.
 * Pure functions (tested). They follow the same contracts as the AI routes, so the UI is exercised for real.
 */
import type { ModifierId, ModifierOutput } from "@/lib/ai/prompts/modifier";
import swapsData from "@/data/swaps.json";
import { findGlossary } from "@/lib/glossary";
import { formatQty } from "@/lib/units";
import { matchIngredient } from "@/lib/voice";
import type { Ingredient, Recipe } from "@/lib/types";

const FAT = /\b(ghee|oil|butter|makhan)\b/i;
const CHILLI = /chil+i|mirch/i;
const flags = (i: Ingredient) => findGlossary(i.name) ?? findGlossary(i.nameEn);
const half = (i: Ingredient) => (i.qty != null ? formatQty(i.qty / 2).replace("½", "1/2").replace("¼", "1/4").replace("¾", "3/4") : null);
const reduce = (i: Ingredient, reason: string): ModifierOutput["ingredientChanges"][number] => ({
  ingredientId: i.id, action: "reduce", newName: null, newQtyRaw: half(i), newUnitRaw: i.qty != null ? i.unit ?? null : null, reason,
});
const remove = (i: Ingredient, reason: string): ModifierOutput["ingredientChanges"][number] => ({ ingredientId: i.id, action: "remove", newName: null, newQtyRaw: null, newUnitRaw: null, reason });
const add = (name: string, qty: string | null, unit: string | null, reason: string): ModifierOutput["ingredientChanges"][number] => ({ ingredientId: null, action: "add", newName: name, newQtyRaw: qty, newUnitRaw: unit, reason });

/** A believable modifier diff without AI (demo only). */
export function demoModifierDiff(r: Recipe, mod: ModifierId): ModifierOutput {
  const ings = r.ingredients.filter((i) => !i.removed);
  const has = (re: RegExp) => ings.some((i) => re.test(`${i.name} ${i.nameEn}`));
  const out: ModifierOutput = { possible: true, summary: "", ingredientChanges: [], stepChanges: [], notes: [] };
  const fats = ings.filter((i) => FAT.test(`${i.name} ${i.nameEn}`));
  switch (mod) {
    case "less_oil":
      out.ingredientChanges = fats.map((i) => reduce(i, "Half is enough in a non-stick pan."));
      out.summary = fats.length ? "Halved the fat; use a non-stick pan." : "There's hardly any fat here already.";
      out.notes = ["If things stick, add a splash of water instead of more oil."];
      break;
    case "healthier":
      out.ingredientChanges = [...fats.map((i) => reduce(i, "Less saturated fat.")), ...ings.filter((i) => /cream/i.test(i.nameEn)).map((i) => ({ ...remove(i, "Use whisked curd off the heat instead."), action: "replace" as const, newName: "curd" }))];
      out.summary = "Less fat, same dish.";
      out.notes = ["Go easy on salt — taste at the end."];
      break;
    case "less_spicy": {
      const ch = ings.filter((i) => CHILLI.test(`${i.name} ${i.nameEn}`));
      out.ingredientChanges = ch.map((i) => reduce(i, "Half the heat; deseed fresh chillies."));
      out.summary = ch.length ? "Halved the chilli." : "This isn't spicy to begin with.";
      out.notes = ["A spoon of curd at the end calms any heat."];
      break;
    }
    case "no_onion_garlic":
    case "jain": {
      const bad = ings.filter((i) => {
        const g = flags(i);
        return g?.onionGarlic || (mod === "jain" && (g?.rootVeg || /ginger|adrak|potato|aloo|carrot/i.test(`${i.name} ${i.nameEn}`)));
      });
      out.ingredientChanges = bad.map((i) => remove(i, mod === "jain" ? "Not eaten in Jain cooking." : "Left out."));
      if (!has(/hing|asafoetida/)) out.ingredientChanges.push(add("hing", null, "chutki", "Adds the savoury depth onion and garlic gave."));
      out.summary = bad.length ? `Removed ${bad.map((i) => i.name).join(", ")}.` : "Nothing to remove — it's already fine.";
      out.notes = ["Add a little extra tomato for body."];
      break;
    }
    case "vrat": {
      const blocker = ings.find((i) => flags(i)?.grain);
      if (blocker) return { possible: false, summary: `${blocker.name} is a grain/pulse, so this dish can't honestly be vrat-friendly.`, ingredientChanges: [], stepChanges: [], notes: ["Try a sabudana khichdi or kuttu puri instead."] };
      out.ingredientChanges = ings
        .filter((i) => !flags(i)?.vratOk || /\bsalt\b|namak/i.test(`${i.name} ${i.nameEn}`))
        .map((i) => (/\bsalt\b|namak/i.test(`${i.name} ${i.nameEn}`) ? { ...remove(i, "Vrat uses rock salt."), action: "replace" as const, newName: "sendha namak" } : remove(i, "Not used in vrat cooking.")));
      out.summary = "Swapped to sendha namak and removed non-vrat items.";
      out.notes = ["Customs differ by family — check yours."];
      break;
    }
    case "restaurant":
      out.ingredientChanges = [...(has(/kasuri methi/) ? [] : [add("kasuri methi", "1", "tsp", "Classic dhaba aroma.")]), add("butter", "1", "tbsp", "Stir in at the end for shine.")];
      out.stepChanges = r.steps.length ? [{ idx: r.steps.length - 1, newText: `${r.steps[r.steps.length - 1].text.replace(/\.$/, "")}, then finish with butter and crushed kasuri methi.` }] : [];
      out.summary = "Richer finish with butter and kasuri methi.";
      break;
    case "ghar_ka":
      out.ingredientChanges = fats.map((i) => reduce(i, "Everyday cooking needs less."));
      out.summary = "Simpler, lighter, everyday version.";
      break;
    case "abroad": {
      const swaps = swapsData.swaps.filter((s) => (s as { abroad?: boolean }).abroad);
      for (const i of ings) {
        const s = swaps.find((x) => [i.name, i.nameEn, i.canonical].some((n) => n.toLowerCase().includes(x.from)));
        if (s) out.ingredientChanges.push({ ingredientId: i.id, action: "replace", newName: s.to[0], newQtyRaw: null, newUnitRaw: null, reason: s.why });
      }
      out.summary = out.ingredientChanges.length ? "Swapped hard-to-find items for supermarket ones." : "Everything here is easy to find abroad.";
      break;
    }
  }
  return out;
}

const SWAPS = swapsData.swaps as Array<{ from: string; to: string[]; why: string }>;

/** nex's answers without AI (demo only): swaps, doneness, flame, amounts, time. Short and spoken-style. */
export function demoNexReply(r: Recipe, stepIdx: number | null, question: string): string {
  const q = question.toLowerCase();
  const step = stepIdx != null ? r.steps[stepIdx] : null;
  const ings = r.ingredients.filter((i) => !i.removed);
  const mentioned = matchIngredient(q, ings);
  if (/instead|substitute|replace|swap|nahi hai|don'?t have|use something else|alternative/.test(q)) {
    const target = mentioned ?? (step ? ings.find((i) => step.ingredientIds.includes(i.id)) : null);
    const s = target && SWAPS.find((x) => [target.name, target.nameEn, target.canonical].some((n) => n.toLowerCase().includes(x.from) || x.from.includes(n.toLowerCase())));
    if (s && target) return /^(skip|leave)/i.test(s.to[0]) ? `No ${target.name}? You can ${s.to[0]}. ${s.why}` : `No ${target.name}? Use ${s.to[0]}. ${s.why}`;
    if (target) return `For ${target.name}, it's best to keep it. If you must, leave it out and taste at the end.`;
    return "Tell me which thing you're missing, and I'll suggest a swap.";
  }
  if (/how much|kitna|kitni|quantity/.test(q) && mentioned) {
    const amt = mentioned.qty != null ? `${formatQty(mentioned.qty)} ${mentioned.unit === "piece" ? "" : mentioned.unit ?? ""}`.trim() : mentioned.qtyRaw ?? "the video didn't say";
    return `${mentioned.name}: ${amt}.${mentioned.source === "ai_estimated" ? " That's my guess, so go by taste." : ""}`;
  }
  if (/done|ready|look like|kaise pata|how do i know|when/.test(q)) {
    return step?.doneness ? `Look for this: ${step.doneness.toLowerCase()}. Then move on.` : "Trust your nose and eyes — when it smells cooked and looks glossy, it's ready.";
  }
  if (/flame|aanch|heat|gas/.test(q)) return step?.flame ? `Keep it on ${step.flame} flame for this step.` : "Medium flame is safest here. Go low if it starts sticking.";
  if (/time|how long|kitni der|minutes/.test(q)) return step?.timerSec ? `About ${Math.max(1, Math.round(step.timerSec / 60))} minutes. Tap the timer and I'll call you.` : "There's no fixed time here — go by how it looks.";
  return "This is a demo, so I only know a few things: swaps, flame, how much, how long, and when it's done. Ask me one of those!";
}
