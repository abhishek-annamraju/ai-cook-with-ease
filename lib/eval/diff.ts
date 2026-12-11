/** Side-by-side rows for the /test detail view: golden vs app, per component. Icons always come with words. */
import type { GoldenCase } from "@/eval/golden/schema";
import type { Recipe } from "@/lib/types";
import { pairIngredients } from "./match";
import { amountsAgree, appAmount, flagged, goldAmount } from "./score";

export type DiffMark = "match" | "approx" | "honesty" | "wrong" | "invented" | "missed";
export const MARK: Record<DiffMark, { icon: string; label: string }> = {
  match: { icon: "✅", label: "match" },
  approx: { icon: "≈", label: "within tolerance / honest estimate" },
  honesty: { icon: "⚠", label: "honesty issue" },
  wrong: { icon: "✗", label: "wrong" },
  invented: { icon: "➕", label: "invented" },
  missed: { icon: "➖", label: "missed" },
};
export interface DiffRow {
  component: string;
  gold: string; // "1/2 tsp turmeric (blog)"
  app: string; // "½ tsp turmeric · creator said"
  mark: DiffMark;
}

const goldText = (q: string | null, u: string | null, name: string, src: string) => `${[q, u].filter(Boolean).join(" ")} ${name}`.trim() + ` (${src})`;

export function ingredientDiff(c: GoldenCase, r: Recipe): DiffRow[] {
  const p = pairIngredients(c.ingredients, r);
  const rows: DiffRow[] = [];
  for (const g of c.ingredients) {
    const pair = p.pairs.find((x) => x.gold === g);
    const comp = g.component ?? "main";
    if (!pair) {
      if (!g.verify) rows.push({ component: comp, gold: goldText(g.qty, g.unit, g.name, g.source), app: "—", mark: "missed" });
      continue;
    }
    const a = pair.app;
    const appText = `${a.qtyRange ? `${a.qtyRange[0]}–${a.qtyRange[1]}` : a.qty ?? a.qtyRaw ?? "?"} ${a.unit ?? a.unitRaw ?? ""} ${a.nameEn || a.name} · ${a.source.replace("_", " ")}`.replace(/\s+/g, " ");
    let mark: DiffMark;
    if (g.unstated || g.approximate) mark = flagged(a) || (a.qty == null && !g.unstated) ? "approx" : "honesty";
    else {
      const ga = goldAmount(g, a.canonical);
      const aa = appAmount(a);
      mark = !ga ? "approx" : aa && amountsAgree(ga, aa) ? (Math.abs(aa.lo - ga.lo) < 1e-9 ? "match" : "approx") : "wrong";
    }
    rows.push({ component: comp, gold: goldText(g.qty, g.unit, g.name, g.source), app: appText, mark });
  }
  for (const i of p.invented) rows.push({ component: "main", gold: "—", app: `${i.qty ?? i.qtyRaw ?? ""} ${i.unit ?? ""} ${i.nameEn || i.name}`.trim(), mark: "invented" });
  return rows;
}
