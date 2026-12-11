/**
 * No-AI fallback: pulls "200 g flour" / "1 cup rice" style lines out of a description. Used when no AI
 * provider is reachable, so the user still gets the creator's own ingredient list (never invented).
 */
import { parseQuantity, resolveUnit } from "@/lib/units";
import type { ExtractOutput } from "@/lib/ai/prompts/extract_recipe";

export interface HeuristicLine {
  qtyRaw: string;
  unitRaw: string | null;
  name: string;
  line: string;
}

const LINE = /^\s*(?:[-•*▪️✅🔸]\s*)?((?:\d+\s+)?\d+(?:[./]\d+)?(?:\s*(?:-|to)\s*\d+(?:[./]\d+)?)?|[½¼¾⅓⅔]|aadha|dedh|dhai|ek|do|teen)\s*([A-Za-z.]+(?:\s+chammach)?)?\s+(?:of\s+)?(.{2,60})$/i;

export function heuristicIngredients(text: string): HeuristicLine[] {
  const out: HeuristicLine[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.length > 80 || /^\d{1,2}:\d{2}/.test(line) || /^\d+[.)]\s/.test(line) || /https?:/.test(line)) continue;
    const m = line.match(LINE);
    if (!m) continue;
    if (parseQuantity(m[1]).value == null) continue;
    const unit = m[2] && resolveUnit(m[2]) ? m[2] : null;
    const name = (unit ? m[3] : `${m[2] ?? ""} ${m[3]}`).trim().replace(/[,.;]+$/, "");
    if (!/[a-zऀ-ॿ]/i.test(name)) continue;
    out.push({ qtyRaw: m[1], unitRaw: unit, name, line });
  }
  return out;
}

export function looksLikeFullRecipe(text: string | null | undefined): boolean {
  if (!text) return false;
  const ingredients = heuristicIngredients(text).length;
  const hasMethod = /\b(method|instructions|directions|steps|how to make|vidhi|banane ki vidhi)\b/i.test(text) || (text.match(/^\s*\d+[.)]\s+\w+/gm)?.length ?? 0) >= 3;
  return ingredients >= 4 && hasMethod;
}

/** A "recipe" with no ingredients and no steps: the model looked but wrote nothing down. A refusal (isRecipe false) is not empty. */
export function isEmptyRecipe(x: ExtractOutput | null | undefined): boolean {
  return Boolean(x && x.isRecipe && !x.steps?.length && !x.ingredients?.length);
}
