/**
 * Turns the AI's raw extraction into our Recipe. All numbers are computed here (lib/units), never by AI.
 * Pure and testable: no network.
 */
import { isIngredientType } from "@/lib/ingredientTypes";
import type { ExtractOutput } from "@/lib/ai/prompts/extract_recipe";
import type { EnrichOutput } from "@/lib/ai/prompts/eli5_and_cues";
import { findGlossary } from "@/lib/glossary";
import { normaliseQuantity } from "@/lib/units";
import { amountBacked } from "./evidence";
import { computeDiet } from "./diet";
import { clamp, overallConfidence } from "./confidence";
import type { Creator, Extraction, Ingredient, Platform, QtySource, Recipe, Section, Step, VisualCueId } from "@/lib/types";

export interface BuildMeta {
  id: string;
  sourceUrl: string;
  platform: Platform;
  videoId?: string | null;
  thumbnailUrl?: string | null;
  creator: Creator;
  chapters?: Array<{ title: string; startSec: number }>;
  lengthSec?: number | null;
  inputKind: Extraction["inputKind"];
  inputPenalty?: number; // e.g. read captions only (didn't watch)
  extraWarnings?: string[];
  /**
   * The creator's own words we read (description + captions, the page, or the pasted text). When given, an amount
   * tagged "creator said" / "on screen" must be backed by it or by the model's quote, else it's shown as ≈.
   */
  sourceText?: string | null;
}

const ALLOWED_SOURCES: QtySource[] = ["creator_said", "on_screen", "ai_estimated", "unknown"];
const src = (s: string): QtySource => (ALLOWED_SOURCES.includes(s as QtySource) ? (s as QtySource) : "unknown");
const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null);
const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function buildRecipe(x: ExtractOutput, meta: BuildMeta): Recipe {
  const warnings = [...(meta.extraWarnings ?? []), ...(x.warnings ?? [])];
  const gaps = [...(x.unknowns ?? [])];

  // Sections: prefer the model's; fall back to chapters.
  let sections: Section[] = (x.sections ?? []).filter((s) => s.id && s.title).map((s) => ({ id: s.id, title: s.title.slice(0, 40), startSec: num(s.startSec) }));
  if (!sections.length && meta.chapters?.length) sections = meta.chapters.map((c, i) => ({ id: `c${i + 1}`, title: c.title, startSec: c.startSec }));
  const sectionIds = new Set(sections.map((s) => s.id));

  // Ingredients (dedupe by name).
  const seen = new Map<string, Ingredient>();
  for (const [i, raw] of (x.ingredients ?? []).entries()) {
    // Strip a leading quantity the model left in the name ("2 sukhi lal mirch" → "sukhi lal mirch").
    let name = (raw.name || raw.nameEn || "").trim();
    if (raw.qtyRaw && name.toLowerCase().startsWith(raw.qtyRaw.toLowerCase() + " ")) name = name.slice(raw.qtyRaw.length).trim();
    if (!name) continue;
    const k = key(name);
    if (seen.has(k)) continue;
    // The creator's own word wins: models sometimes 'translate' ghee as butter.
    const g = findGlossary(name) ?? findGlossary(raw.nameEn);
    const aiSource = src(raw.source);
    const aiRange: [number, number] | null =
      aiSource === "ai_estimated" && num(raw.estimateLow) != null && num(raw.estimateHigh) != null && raw.estimateHigh! >= raw.estimateLow!
        ? [raw.estimateLow!, raw.estimateHigh!]
        : null;
    const n = normaliseQuantity({
      qtyRaw: raw.qtyRaw,
      unitRaw: raw.unitRaw ?? (aiRange ? raw.estimateUnit : null),
      name: g?.canonical ?? raw.nameEn ?? name,
      aiSource,
      aiRange,
    });
    // "The creator said 1 tsp" must be backed by their words or the model's own quote; else it's an estimate (≈).
    if ((n.source === "creator_said" || n.source === "on_screen") && n.qty != null && meta.sourceText !== undefined) {
      const backed = amountBacked({
        value: n.qtyRange?.[0] ?? n.qty,
        names: [name, raw.nameEn, g?.en, g?.hi, ...(g?.names ?? [])],
        quote: raw.evidence,
        text: meta.sourceText,
      });
      if (!backed) {
        n.source = "ai_estimated";
        n.note = [n.note, "Not found in the creator's words: treat as an estimate."].filter(Boolean).join(" ");
      }
    }
    const mentioned = (x.unknowns ?? []).some((u) => [name, raw.nameEn].some((nm) => nm && u.toLowerCase().includes(nm.toLowerCase())));
    if (n.gap && !raw.optional && !mentioned) gaps.push(n.gap);
    const ing: Ingredient = {
      id: `i${i + 1}`,
      name,
      nameEn: g?.en ?? raw.nameEn ?? name,
      nameHi: g?.hi ?? null,
      canonical: g?.canonical ?? key(raw.nameEn || name),
      icon: g?.icon ?? null,
      group: isIngredientType(raw.group) ? raw.group : null,
      prep: raw.prep ?? null,
      section: raw.sectionId && sectionIds.has(raw.sectionId) ? raw.sectionId : null,
      qtyRaw: raw.qtyRaw ?? null,
      unitRaw: raw.unitRaw ?? null,
      qty: n.qty,
      unit: n.unit,
      qtyRange: n.qtyRange,
      grams: n.grams,
      source: n.source,
      confidence: clamp(raw.confidence ?? 0.5),
      evidence: raw.evidence || raw.timestampSec != null ? { snippet: raw.evidence ?? null, timestampSec: num(raw.timestampSec) } : null,
      optional: Boolean(raw.optional),
      note: n.note,
    };
    seen.set(k, ing);
  }
  const ingredients = [...seen.values()];

  // Steps, with ingredient links resolved by name.
  const byName = new Map<string, Ingredient>();
  for (const ing of ingredients) for (const n of [ing.name, ing.nameEn, ing.canonical]) byName.set(key(n), ing);
  const resolve = (n: string) => byName.get(key(n)) ?? ingredients.find((i) => key(n).includes(key(i.name)) || key(i.name).includes(key(n)));

  const missing = new Set<string>();
  const steps: Step[] = (x.steps ?? [])
    .filter((s) => s.text?.trim())
    .map((s, i) => {
      const ids: string[] = [];
      for (const n of s.ingredientNames ?? []) {
        const hit = resolve(n);
        if (hit) ids.push(hit.id);
        else missing.add(n);
      }
      const flame = s.flame && ["low", "medium", "high"].includes(s.flame.toLowerCase()) ? (s.flame.toLowerCase() as Step["flame"]) : null;
      return {
        idx: i,
        sectionId: s.sectionId && sectionIds.has(s.sectionId) ? s.sectionId : null,
        text: s.text.trim(),
        eli5Text: null,
        ingredientIds: [...new Set(ids)],
        timerSec: num(s.timerSec),
        timerSource: s.timerSec != null ? src(s.timerSource) : null,
        whistles: num(s.whistles),
        doneness: null,
        visualCueId: null,
        flame,
        timestampSec: num(s.timestampSec),
        confidence: clamp(s.confidence ?? 0.5),
        evidence: s.evidence ? { snippet: s.evidence, timestampSec: num(s.timestampSec) } : null,
        prepAhead: null,
      };
    });

  // Cross-check: every ingredient used in a step must be in the list (and vice versa).
  if (missing.size) warnings.push(`Used in the steps but missing from the list: ${[...missing].slice(0, 5).join(", ")}. Check the video.`);
  const used = new Set(steps.flatMap((s) => s.ingredientIds));
  const unused = ingredients.filter((i) => !used.has(i.id) && !i.optional);
  if (unused.length && steps.length) warnings.push(`Listed but not used in any step: ${unused.slice(0, 5).map((i) => i.nameEn).join(", ")}.`);

  // Clamp timestamps to video length.
  if (meta.lengthSec) {
    for (const s of steps) if (s.timestampSec != null && s.timestampSec > meta.lengthSec) s.timestampSec = null;
    for (const i of ingredients) if (i.evidence?.timestampSec != null && i.evidence.timestampSec > meta.lengthSec) i.evidence.timestampSec = null;
  }

  if ((x.otherDishes ?? []).length) warnings.push(`This video also makes: ${x.otherDishes.join(", ")}. I wrote down the main dish only.`);
  const servings = num(x.servings);
  if (servings == null) gaps.push("Servings weren't mentioned.");

  const diet = computeDiet(ingredients);
  const extraction: Extraction = {
    pipeline: [],
    model: "",
    costUsd: 0,
    tokensIn: 0,
    tokensOut: 0,
    overallConfidence: overallConfidence(ingredients, steps, warnings, meta.inputPenalty ?? 0),
    warnings: [...new Set(warnings)],
    promptVersions: [],
    durationMs: 0,
    inputKind: meta.inputKind,
  };

  return {
    id: meta.id,
    sourceUrl: meta.sourceUrl,
    platform: meta.platform,
    videoId: meta.videoId ?? null,
    thumbnailUrl: meta.thumbnailUrl ?? null,
    creator: meta.creator,
    title: x.title?.trim() || "Untitled recipe",
    summary: x.summary ?? null,
    cuisineRegion: x.cuisineRegion ?? null,
    tags: [],
    dietTags: diet.dietTags,
    allergens: diet.allergens,
    servings,
    servingsSource: servings != null ? src(x.servingsSource) : "unknown",
    timeToTable:
      x.prepMin != null || x.cookMin != null || x.passiveMin != null
        ? { prepMin: num(x.prepMin), cookMin: num(x.cookMin), passiveMin: num(x.passiveMin), source: src(x.timeSource) }
        : null,
    equipment: (x.equipment ?? []).slice(0, 12),
    ingredients,
    sections,
    steps,
    tadka: null,
    prepAhead: [],
    gaps: [...new Set(gaps)],
    extraction,
    createdAt: new Date().toISOString(),
  };
}

const CUES = new Set<VisualCueId>(["stir", "oil_separates", "golden_onions", "mushy", "toss", "pressure_whistle", "simmer", "boil", "tadka_splutter", "knead", "rest", "chop", "fry_golden", "none"]);

/** Merges the ELI5/cues pass. Refuses any ELI5 text that changes a number from the original step. */
export function applyEnrichment(recipe: Recipe, e: EnrichOutput): Recipe {
  const steps = recipe.steps.map((s) => {
    const m = e.steps.find((x) => x.idx === s.idx);
    if (!m) return s;
    const eli5 = numbersPreserved(s.text, m.eli5Text) ? m.eli5Text : null;
    return {
      ...s,
      eli5Text: eli5,
      doneness: m.doneness,
      visualCueId: CUES.has(m.visualCueId as VisualCueId) ? (m.visualCueId as VisualCueId) : null,
      prepAhead: m.prepAhead,
    };
  });
  // Steps that need a whistle cue even if the model forgot.
  for (const s of steps) if (s.whistles && !s.visualCueId) s.visualCueId = "pressure_whistle";
  const tadka = e.tadka.length
    ? e.tadka.map((t) => {
        const ing = recipe.ingredients.find((i) => key(i.name) === key(t.name) || key(i.nameEn) === key(t.name));
        return { name: t.name, cue: t.cue, ingredientId: ing?.id ?? null };
      })
    : null;
  const prepAhead = [...new Set([...e.prepAhead, ...steps.map((s) => s.prepAhead).filter(Boolean) as string[]])];
  const tags = [...new Set([e.dishType, ...e.tags, recipe.cuisineRegion ?? ""].map((t) => t.toLowerCase().trim()).filter(Boolean))].slice(0, 10);
  return { ...recipe, steps, tadka, prepAhead, tags };
}

/** True when every number in `original` still appears in `rewritten`, and no new numbers were added. */
export function numbersPreserved(original: string, rewritten: string): boolean {
  const nums = (s: string) => (s.match(/\d+(?:[.,/]\d+)?/g) ?? []).map((n) => n.replace(",", "."));
  const a = nums(original).sort();
  const b = nums(rewritten).sort();
  return a.length === b.length && a.every((n, i) => n === b[i]);
}
