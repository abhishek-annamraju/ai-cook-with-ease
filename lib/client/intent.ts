"use client";
import { fromIntent, type VoiceCommand } from "@/lib/voice";

let last = 0;

/**
 * Asks the server what the cook meant (voice_intent.v1), for phrases the on-device parser didn't catch.
 * Throttled, with a short timeout so the kitchen never waits long; any failure means "do nothing".
 */
export async function understand(
  text: string,
  alternatives: string[],
  ctx: { stage: string; recipeId?: string | null; step?: string | null; items?: string[] },
): Promise<VoiceCommand> {
  const now = Date.now();
  if (now - last < 1200) return { type: "none" };
  last = now;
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
