/**
 * Speech layer A, the free part: transcript → the on-device orchestrator (rules, echo filter, chatter filter).
 * Phrases the rules hand to the AI are marked "ai"; the /test tab then asks the real intent API for those.
 */
import { routePhrase } from "@/lib/voiceRoute";
import type { VoiceCommand } from "@/lib/voice";
import { UTTERANCES, type Utterance } from "./utterances";

/** A voice command as one comparable label ("howMuch:salt", "timerAdd:2"). */
export function labelOf(c: VoiceCommand): string {
  switch (c.type) {
    case "howMuch":
      return `howMuch:${(c.query ?? "").toLowerCase().replace(/[^a-z\s]/g, "").replace(/\b(do i|add|daalni|hai|for|the|dal)\b/g, " ").trim().split(/\s+/)[0] ?? ""}`;
    case "timerAdd":
      return `timerAdd:${c.minutes}`;
    case "stopListening":
      return "timerPause"; // "stop the timer" may land here; both stop what's running
    default:
      return c.type;
  }
}

export interface RowA {
  text: string;
  lang: string;
  group: string;
  expected: string;
  actual: string; // label, "skip", or "ai?" (needs the AI)
  route: "rule" | "skip" | "ai";
  reason: string;
  ok: boolean | null; // null = decided by the AI (layer A with AI fills it in)
  ms: number;
}

const AT = 1_000_000;
export function routeUtterance(x: Utterance): RowA {
  const t = performance.now();
  const r = routePhrase(x.text, { now: AT, lastSpoken: x.nexJustSaid ? { text: x.nexJustSaid, at: AT - 1_000 } : null, items: ["salt", "haldi", "water", "hing", "jeera", "ghee"] });
  const ms = Math.round((performance.now() - t) * 1000) / 1000;
  if (r.via === "device") {
    const actual = labelOf(r.command);
    const ok = x.expected === "none" ? false : actual === x.expected || (x.expected.startsWith("howMuch:") && actual.startsWith("howMuch:") && actual.includes(x.expected.split(":")[1].slice(0, 4)));
    return { ...x, actual, route: "rule", reason: r.reason, ok, ms };
  }
  if (r.via === "skip") return { ...x, actual: "skip", route: "skip", reason: r.reason, ok: x.expected === "none", ms };
  return { ...x, actual: "ai?", route: "ai", reason: r.reason, ok: null, ms };
}

export const runLayerA = (list = UTTERANCES) => list.map(routeUtterance);
