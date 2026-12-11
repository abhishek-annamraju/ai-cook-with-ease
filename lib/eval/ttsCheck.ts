/**
 * Read-aloud checks (§5.4), free and automatic: every step of every golden recipe (and of the app's own output
 * when a run produced one), plus every stated amount, as the voice would get it. Flags text that is empty,
 * cut short, or still has symbols and abbreviations a voice reads badly ("1/2", "tsp", "≈").
 * Time to first audio needs a real device: it's on the manual checklist.
 */
import { speakable } from "@/lib/speakText";
import type { GoldenCase } from "@/eval/golden/schema";
import type { ResultsDoc } from "./report";

const LEFTOVER: Record<"en" | "hi", RegExp> = {
  en: /\d+\s*\/\s*\d+|[½¼¾⅓⅔⅛≈✓⟦⟧]|\b(tsp|tbsp)\b/i,
  hi: /\d+\s*\/\s*\d+|[½¼¾⅓⅔⅛≈✓⟦⟧]|\b(tsp|tbsp|cups?|half)\b/i,
};

export function checkSpeakable(text: string, lang: "en" | "hi" = "en"): string | null {
  const said = speakable(text, lang);
  if (!said.trim()) return "empty";
  const left = said.match(LEFTOVER[lang]);
  if (left) return `still says “${left[0]}”`;
  if (said.length < text.replace(/[⟦⟧*_#✓≈·]/g, "").trim().length * 0.6) return "cut short";
  return null;
}

export interface TtsDoc {
  steps: number;
  ok: number;
  issues: string[];
}

export function ttsChecks(golden: GoldenCase[], results: ResultsDoc): TtsDoc {
  const items: Array<{ where: string; text: string; lang: "en" | "hi" }> = [];
  for (const c of golden) {
    c.steps.forEach((s, i) => items.push({ where: `${c.id} step ${i + 1}`, text: s.text, lang: "en" }));
    for (const g of c.ingredients) {
      const amount = [g.qty ?? "", g.unit ?? ""].join(" ").trim();
      if (amount) for (const lang of ["en", "hi"] as const) items.push({ where: `${c.id} ${g.name} (${lang})`, text: `${amount} ${g.name}`, lang });
    }
    const app = results[c.id]?.first?.recipe;
    app?.steps.forEach((s, i) => items.push({ where: `${c.id} app step ${i + 1}`, text: s.eli5Text || s.text, lang: "en" }));
  }
  const issues: string[] = [];
  for (const x of items) {
    const problem = checkSpeakable(x.text, x.lang);
    if (problem) issues.push(`${x.where}: ${problem}`);
  }
  return { steps: items.length, ok: items.length - issues.length, issues };
}
