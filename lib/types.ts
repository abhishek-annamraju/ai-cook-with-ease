/** Core recipe data model. Every value carries a source, a confidence score and evidence. */
import type { IngredientType } from "@/lib/ingredientTypes";

export type QtySource =
  | "creator_said" // spoken in the video / written by the creator in the description
  | "on_screen" // shown as on-screen text
  | "converted" // computed by lib/units from a creator value (never by AI)
  | "estimated_vague" // a 'by eye' measure (chutki, mutthi) mapped to a typical value from data/vague.json
  | "ai_estimated" // AI guessed; always shown as a range and labelled
  | "unknown"; // nobody said; we show a gap

export type Platform = "youtube" | "instagram" | "blog" | "photo" | "text" | "library";

export interface Evidence {
  timestampSec?: number | null;
  snippet?: string | null;
}

export interface Creator {
  name: string;
  handle?: string | null;
  channelUrl?: string | null;
}

export interface Ingredient {
  id: string;
  name: string; // as the creator called it (e.g. "jeera")
  nameEn: string; // English
  nameHi?: string | null; // Devanagari
  nameSaid?: string | null; // the creator's own word when the English view shows nameEn ("pyaaz")
  canonical: string; // single noun for search ("cumin")
  icon?: string | null; // emoji (older recipes); photo icons come from lib/ingredientIcon
  group?: IngredientType | null; // what kind of ingredient (for "By type"), set by the AI from a fixed list
  prep?: string | null; // "finely chopped"
  section?: string | null;
  qtyRaw?: string | null; // exactly as said/shown — set by AI
  unitRaw?: string | null; // exactly as said/shown — set by AI
  qty?: number | null; // computed by lib/units, never by AI
  unit?: string | null;
  qtyRange?: [number, number] | null;
  grams?: number | null; // only when a density exists
  source: QtySource;
  confidence: number; // 0..1
  evidence?: Evidence | null;
  optional?: boolean;
  note?: string | null; // e.g. "a katori is 100–200 ml; we used 150 ml"
  modifiedBy?: string | null; // modifier id when a personal modifier changed this (original is kept)
  swap?: { from: string; to?: string | null; note?: string | null; skipped?: boolean } | null; // the cook didn't have it
  removed?: boolean;
}

export interface Section {
  id: string;
  title: string; // "Masala", "Gravy", "Tadka"
  startSec?: number | null;
}

export type VisualCueId =
  | "stir"
  | "oil_separates"
  | "golden_onions"
  | "mushy"
  | "toss"
  | "pressure_whistle"
  | "simmer"
  | "boil"
  | "tadka_splutter"
  | "knead"
  | "rest"
  | "chop"
  | "fry_golden"
  | "none";

export interface Step {
  idx: number;
  sectionId?: string | null;
  text: string; // faithful to the creator
  eli5Text?: string | null; // simplest possible wording
  ingredientIds: string[]; // quantities shown inline
  timerSec?: number | null;
  timerSource?: QtySource | null;
  whistles?: number | null;
  doneness?: string | null; // "onions turn golden brown"
  visualCueId?: VisualCueId | null;
  flame?: "low" | "medium" | "high" | null;
  timestampSec?: number | null;
  confidence: number;
  evidence?: Evidence | null;
  prepAhead?: string | null; // "soak rajma overnight"
  modifiedBy?: string | null;
  textHi?: string | null; // helper view translation (numbers restored by code)
}

export interface TadkaItem {
  ingredientId?: string | null;
  name: string;
  cue: string; // "when it splutters"
}

export interface Extraction {
  pipeline: string[]; // e.g. ["cache-miss", "captions", "claude"]
  model: string;
  costUsd: number;
  tokensIn: number;
  tokensOut: number;
  overallConfidence: number;
  warnings: string[];
  promptVersions: string[];
  durationMs: number;
  inputKind: "video" | "transcript" | "description" | "page" | "image" | "text";
}

export interface Recipe {
  id: string;
  sourceUrl: string;
  platform: Platform;
  videoId?: string | null;
  thumbnailUrl?: string | null;
  creator: Creator;
  title: string;
  titleHi?: string | null;
  summary?: string | null;
  cuisineRegion?: string | null;
  tags: string[];
  dietTags: string[]; // veg, egg, non-veg, jain, no-onion-garlic, vrat, vegan
  allergens: string[];
  servings?: number | null;
  servingsSource?: QtySource | null;
  timeToTable?: { prepMin?: number | null; cookMin?: number | null; passiveMin?: number | null; source?: QtySource } | null;
  equipment: string[];
  ingredients: Ingredient[];
  sections: Section[];
  steps: Step[];
  tadka?: TadkaItem[] | null;
  /** English translations of Hinglish text (lib/recipe/english.ts keys), cached by /api/translate. */
  english?: Record<string, string> | null;
  prepAhead: string[];
  gaps: string[]; // what couldn't be determined, shown to the user
  extraction: Extraction;
  createdAt: string;
  corrections?: number;
}

export interface ProgressEvent {
  type: "progress";
  stage: string;
  message: string; // nex's voice
}

export interface DoneEvent {
  type: "done";
  recipe: Recipe;
  cached: boolean;
  lowConfidence: boolean;
}

export interface ErrorEvent {
  type: "error";
  code: ExtractErrorCode;
  message: string; // friendly
  hint?: string;
  /** Step-by-step server notes (no secrets), shown under "Details" so a failure can be reported. */
  debug?: string[];
}

export type ExtractErrorCode =
  | "bad_url"
  | "instagram_soon"
  | "not_cooking"
  | "no_attribution"
  | "unavailable" // private/removed
  | "no_content" // we couldn't read enough
  | "blocked"
  | "quota"
  | "rate_limited"
  | "ai_down"
  | "unsafe"
  | "internal";

export type StreamEvent = ProgressEvent | DoneEvent | ErrorEvent;
