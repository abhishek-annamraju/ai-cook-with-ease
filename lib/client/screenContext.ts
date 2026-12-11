"use client";
import { qtyText } from "@/components/recipe/Qty";
import type { MeasureSystem } from "@/lib/units";
import type { Recipe } from "@/lib/types";
import type { ScreenContext } from "./intent";

/** Builds what the voice AI is told about the page: the dish, where the cook is, ingredients, buttons, state. */
const PAGES = { overview: "Overview", ingredients: "Ingredients", prep: "Prepare", cook: "Cook" } as const;
export function pageName(stage: keyof typeof PAGES, extra?: string) {
  const n = Object.keys(PAGES).indexOf(stage) + 1;
  return `${PAGES[stage]} (page ${n} of 4: Overview → Ingredients → Prepare → Cook)${extra ? ` — ${extra}` : ""}`;
}

export function screenFor(
  r: Recipe,
  opts: {
    stage: keyof typeof PAGES;
    factor: number;
    measure: MeasureSystem;
    servings?: number | null;
    version?: string | null;
    actions: string[];
    state?: string[];
    now?: string | null;
    next?: string | null;
    extra?: string;
    withSteps?: boolean;
  },
): ScreenContext {
  const ings = r.ingredients.filter((i) => !i.removed);
  return {
    dish: `${r.title} by ${r.creator.name}${r.cuisineRegion ? ` (${r.cuisineRegion})` : ""}, ${r.steps.length} steps`,
    page: pageName(opts.stage, opts.extra),
    now: opts.now ?? null,
    next: opts.next ?? null,
    steps: opts.withSteps ? r.steps.map((s, i) => `${i + 1}. ${s.text.slice(0, 48)}`) : undefined,
    ingredients: ings.slice(0, 30).map((i) => `${qtyText(i, opts.factor, opts.measure)} ${i.name}${i.nameSaid ? ` (${i.nameSaid})` : ""}`),
    actions: opts.actions,
    state: [
      opts.servings ? `serves ${opts.servings}` : "",
      `units: ${opts.measure === "us" ? "cups and spoons" : opts.measure === "metric" ? "grams and ml" : "katori bowls and spoons"}`,
      opts.version ? `version: ${opts.version}` : "version: the creator's original",
      ...(opts.state ?? []),
    ].filter(Boolean),
  };
}

/** The buttons every recipe page has (top bar). */
export const COMMON_ACTIONS = ["Listen (nex reads this page aloud)", "Hands-free on/off", "Ask nex any cooking question ('nex, …')", "Back / Next page"];
