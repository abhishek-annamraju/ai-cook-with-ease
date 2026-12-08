"use client";
import clsx from "clsx";
import { displayQuantity, type MeasureSystem } from "@/lib/units";
import type { Ingredient, QtySource } from "@/lib/types";

export const SOURCE_LABEL: Record<QtySource, { label: string; short: string; cls: string; icon: string }> = {
  creator_said: { label: "The creator said this", short: "Creator said", cls: "q-creator", icon: "✓" },
  on_screen: { label: "Shown on screen in the video", short: "On screen", cls: "q-creator", icon: "✓" },
  converted: { label: "Converted from what the creator said", short: "Converted", cls: "q-creator", icon: "↔" },
  estimated_vague: { label: "A 'by eye' measure — this is a typical amount", short: "By eye", cls: "q-estimate", icon: "≈" },
  ai_estimated: { label: "Not stated — this is Dadi's estimate", short: "Estimate", cls: "q-estimate", icon: "≈" },
  unknown: { label: "Not stated in the video", short: "Not stated", cls: "q-unknown", icon: "?" },
};

/** Quantity text styled by where it came from (shape + colour + icon, never colour alone). */
export function qtyText(ing: Ingredient, factor: number, system: MeasureSystem): string {
  const q = displayQuantity(ing, factor, system);
  if (q) return q;
  if (ing.qtyRaw) return ing.qtyRaw;
  if (ing.source === "estimated_vague" && ing.unitRaw) return ing.unitRaw;
  return "amount?";
}

export function Qty({ ing, factor = 1, system = "indian", className }: { ing: Ingredient; factor?: number; system?: MeasureSystem; className?: string }) {
  const s = SOURCE_LABEL[ing.source];
  return (
    <span className={clsx("whitespace-nowrap font-bold", s.cls, className)}>
      <span aria-hidden className="mr-0.5 text-[0.8em]">{s.icon}</span>
      {qtyText(ing, factor, system)}
      <span className="sr-only"> ({s.short})</span>
    </span>
  );
}
