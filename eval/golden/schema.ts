/** Golden dataset schema (eval/golden/*.json). Hand-verified ground truth for the /test tab. */
export type Source = "blog" | "description" | "spoken" | "on_screen" | "unknown";

export type GoldenIngredient = {
  name: string;
  hindi?: string;
  aliases?: string[];
  component?: string;
  qty: string | null; // as the creator gave it, e.g. "1/2", "2-3", "pinch"
  unit: string | null; // "tsp", "tbsp", "cup", "inch", "clove", "piece", null
  source: Source;
  unstated?: boolean; // true → the app MUST mark it estimated / unknown (honesty)
  approximate?: boolean; // "pinch", "small ball", "few tbsp", ranges
  verify?: boolean; // still to be confirmed after watching: neither counted for nor against the app
  note?: string;
};

export type GoldenStep = { idx: number; component?: string; text: string; keywords: string[]; timestampSec: number | null; verify?: boolean };

export type GoldenCase = {
  id: string;
  slot: number;
  difficulty: "easy" | "easy-medium" | "medium" | "medium-hard" | "hard" | "refusal";
  provisional?: boolean;
  url: string;
  title: string;
  channel: string;
  channelUrl: string;
  durationSec: number | null;
  uploadDate: string | null;
  language: string[];
  writtenSource: string | null;
  servings: string | null;
  verifyFields?: string[]; // top-level fields still to be verified (durationSec, uploadDate, url, steps…)
  ingredients: GoldenIngredient[];
  steps: GoldenStep[];
  timers: { label: string; value: string }[];
  whistles?: number;
  indianCues: { tadkaOrder?: string[]; doneness?: string[]; toTaste?: string[]; other?: string[] };
  scaling2x: { name: string; expected: string; scalable: boolean }[];
  diet: { veg: boolean; vegan: boolean | "depends"; jain: boolean | "grey"; vrat: boolean };
  allergens: string[]; // must be flagged
  possibleAllergens?: string[]; // "may contain" flags (e.g. hing → gluten)
  traps: string[]; // known wrong answers → auto-checked where possible (lib/eval/traps.ts)
  expectRefusal?: boolean;
  verifyChecklist: string[];
};

/** Hing is often cut with wheat flour: treat it as "may contain gluten" the same way in every case. */
export const HING_MAY_CONTAIN_GLUTEN = true;
