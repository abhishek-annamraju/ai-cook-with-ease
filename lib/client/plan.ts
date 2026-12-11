"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Currency, PlanId } from "@/lib/plans";

/**
 * DEMO plan state, on this device only. No payments: "upgrading" here only previews what Pro looks like.
 * Counts imports per month for the one soft "you've hit the free limit" prompt (nothing is blocked).
 */
interface PlanState {
  plan: PlanId; // what this demo is previewing
  currency: Currency | null; // manual choice on the pricing page; null = guessed from the browser
  sponsored: boolean | null; // Settings → Sponsored content; null = plan default (Free on, Pro off)
  imports: Record<string, number>; // "2026-12" → imports this month
  sheet: null | { kind: "upsell"; reason: string } | { kind: "demoPay"; what: string };
  set: (p: Partial<Omit<PlanState, "set">>) => void;
}

export const usePlan = create<PlanState>()(
  persist(
    (set) => ({ plan: "free", currency: null, sponsored: null, imports: {}, sheet: null, set: (p) => set(p) }),
    { name: "gk-plan", version: 1, partialize: ({ plan, currency, sponsored, imports }) => ({ plan, currency, sponsored, imports }) },
  ),
);

const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export const importsThisMonth = () => usePlan.getState().imports[monthKey()] ?? 0;

/** Sponsored swaps / appliance tags / partner cards: on for Free, off for Pro, unless the cook chose. */
export const sponsoredOn = (s: Pick<PlanState, "plan" | "sponsored">) => s.sponsored ?? s.plan === "free";

/** The Pro sheet, at most once per browser session and never during cooking (callers are outside cook mode). */
export function openUpsell(reason: string): boolean {
  if (typeof window === "undefined" || usePlan.getState().plan !== "free") return false;
  if (sessionStorage.getItem("gk-upsell-shown")) return false;
  sessionStorage.setItem("gk-upsell-shown", "1");
  usePlan.getState().set({ sheet: { kind: "upsell", reason } });
  return true;
}

export const openDemoPay = (what: string) => usePlan.getState().set({ sheet: { kind: "demoPay", what } });

/** Count a new (not cached) import. Past the free limit the home page shows one quiet line — never a pop-up after an import. */
export function countImport() {
  const s = usePlan.getState();
  const k = monthKey();
  s.set({ imports: { ...s.imports, [k]: (s.imports[k] ?? 0) + 1 } });
}
