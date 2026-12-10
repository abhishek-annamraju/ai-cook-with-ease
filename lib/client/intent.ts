"use client";
import { fromIntent, type VoiceCommand } from "@/lib/voice";
import { routePhrase } from "@/lib/voiceRoute";
import { lastSpoken } from "@/lib/client/speech";
import { isDemoId } from "@/lib/demo";

const recentAi: { text: string; at: number }[] = [];

export interface HearContext {
  stage: string;
  recipeId?: string | null;
  step?: string | null;
  items?: string[];
}

/**
 * Every phrase the mic hears goes through the orchestrator (lib/voiceRoute.ts), which decides on the spot:
 * free on-device match, Claude Haiku for what it can't place, or ignore (echo, filler, chatter, over budget).
 * `onThinking` fires only when the AI is actually asked, so the UI can say "working out what you meant…".
 */
/** Shown when the demo recipe hears something only the AI could place (the demo makes no AI calls). */
export const DEMO_MISS = "In the demo, nex only knows set phrases (no AI). Try “no onion-garlic”, “serves 4” or “next”.";

export async function hear(
  text: string,
  alternatives: string[],
  ctx: HearContext,
  onThinking?: (on: boolean) => void,
  onDemoMiss?: () => void,
): Promise<VoiceCommand> {
  const now = Date.now();
  while (recentAi.length && now - recentAi[0].at > 60_000) recentAi.shift();
  const route = routePhrase(text, { items: ctx.items, lastSpoken: lastSpoken(), recentAi, now });
  if (route.via === "device") return route.command;
  if (route.via === "skip") return { type: "none" };
  if (isDemoId(ctx.recipeId)) {
    onDemoMiss?.();
    return { type: "none" };
  }
  recentAi.push({ text, at: now });
  onThinking?.(true);
  try {
    return await understand(text, alternatives, ctx);
  } finally {
    onThinking?.(false);
  }
}

/** Asks the server what the cook meant (voice_intent, Claude Haiku). Short timeout; any failure means "do nothing". */
export async function understand(text: string, alternatives: string[], ctx: HearContext): Promise<VoiceCommand> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 6000);
  try {
    const r = await fetch("/api/intent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, alternatives: alternatives.filter((a) => a !== text), ...ctx }),
      signal: ac.signal,
    });
    return fromIntent(await r.json());
  } catch {
    return { type: "none" };
  } finally {
    clearTimeout(t);
  }
}
