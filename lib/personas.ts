/** Who the cook is and what they'll use nex for: shapes the plan we suggest and a few defaults. */
import type { PlanId } from "@/lib/plans";

export type PersonaId = "solo" | "family" | "helper" | "abroad" | "learner";
export type UseId = "everyday" | "healthy" | "festivals" | "helper" | "learn" | "snacks";

export const PERSONAS: Array<{ id: PersonaId; icon: string; label: string; hint: string; plan: PlanId }> = [
  { id: "solo", icon: "🧑‍🍳", label: "Cooking for myself", hint: "Quick, tasty meals for one or two", plan: "free" },
  { id: "family", icon: "👨‍👩‍👧", label: "Cooking for my family", hint: "Everyday meals, healthier versions", plan: "pro" },
  { id: "helper", icon: "🧑‍🤝‍🧑", label: "My cook makes our food", hint: "Guide them in their language", plan: "household" },
  { id: "abroad", icon: "✈️", label: "Cooking away from home", hint: "Home food abroad, local swaps", plan: "pro" },
  { id: "learner", icon: "🌱", label: "Learning to cook", hint: "Step by step, simple words", plan: "free" },
];

export const USES: Array<{ id: UseId; label: string }> = [
  { id: "everyday", label: "Everyday meals" },
  { id: "healthy", label: "Healthier / diet versions" },
  { id: "festivals", label: "Festival cooking" },
  { id: "helper", label: "Guiding my cook" },
  { id: "learn", label: "Learning new dishes" },
  { id: "snacks", label: "Quick snacks" },
];

/** The plan that fits: a helper means Household; healthy/festival use leans Pro; otherwise the persona's default. */
export function recommendedPlan(persona: PersonaId | null | undefined, uses: UseId[] = []): PlanId {
  if (persona === "helper" || uses.includes("helper")) return "household";
  const base = PERSONAS.find((p) => p.id === persona)?.plan ?? "free";
  if (base === "free" && (uses.includes("healthy") || uses.includes("festivals"))) return "pro";
  return base;
}

/** "abhishek  K." → "abhishek k" (how a name is looked up when someone signs back in). */
export const nameKey = (name: string) => name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
/** A tidy display name: trimmed, single spaces, at most 30 characters. */
export const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, 30);
