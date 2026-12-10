"use client";
import { fromIntent, invertCommand, type VoiceCommand } from "@/lib/voice";
import { routePhrase } from "@/lib/voiceRoute";
import { lastSpoken } from "@/lib/client/speech";
import { isDemoId } from "@/lib/demo";

const recentAi: { text: string; at: number }[] = [];

/** The last thing nex did because of something the cook said: kept so "no no, I meant…" can fix it. */
let lastAction: { said: string; alternatives: string[]; command: VoiceCommand; at: number; ctx: HearContext } | null = null;

export interface HearContext {
  stage: string;
  recipeId?: string | null;
  step?: string | null;
  items?: string[];
}

/** What to do with a phrase: run these commands in order (an undo first, when fixing a mistake), then maybe say `say`. */
export interface HearResult {
  commands: VoiceCommand[];
  say?: string;
  /** Who decided: the free on-device rules can be escalated to the AI if the screen can't act on their answer. */
  via?: "device" | "ai" | "fix";
}

/** What nex is asked when the cook doesn't have an ingredient (the cheap "Ask nex" model answers). */
export const missingQuestion = (name: string) =>
  `I don't have ${name}. Can I skip it, or what can I use instead? Answer in one or two short sentences.`;

/**
 * A rule matched but the screen couldn't act on it ("all dal ingredients" with no such item): ask the cheap AI
 * what was meant. Never in the demo, and within the same per-minute budget.
 */
export async function escalate(text: string, alternatives: string[], ctx: HearContext): Promise<VoiceCommand> {
  if (isDemoId(ctx.recipeId)) return { type: "none" };
  const now = Date.now();
  while (recentAi.length && now - recentAi[0].at > 60_000) recentAi.shift();
  if (recentAi.length >= 8) return { type: "none" };
  recentAi.push({ text, at: now });
  const c = await understand(text, alternatives, ctx);
  remember(text, alternatives, c, ctx);
  return c;
}

/** Shown when the demo recipe hears something only the AI could place (the demo makes no AI calls). */
export const DEMO_MISS = "In the demo, nex only knows set phrases (no AI). Try “no onion-garlic”, “serves 4” or “next”.";
const SORRY_AGAIN = "Sorry about that! Undone. Could you say it again?";
const SORRY_UNCLEAR = "Sorry, I didn't catch what you wanted. Could you say it another way?";

/** Remembers the action and where it happened (an undo of "next" lands back there, so the fix needs that screen). */
const remember = (said: string, alternatives: string[], command: VoiceCommand, ctx: HearContext) => {
  lastAction = command.type === "none" ? lastAction : { said, alternatives, command, at: Date.now(), ctx };
};

/**
 * Every phrase the mic hears goes through the orchestrator (lib/voiceRoute.ts), which decides on the spot:
 * free on-device match, Claude Haiku for what it can't place, a stronger model when the cook says nex got it
 * wrong, or ignore (echo, filler, chatter, over budget). `onThinking` fires only while an AI is asked.
 */
export async function hear(
  text: string,
  alternatives: string[],
  ctx: HearContext,
  onThinking?: (on: boolean) => void,
  onDemoMiss?: () => void,
): Promise<HearResult> {
  const now = Date.now();
  while (recentAi.length && now - recentAi[0].at > 60_000) recentAi.shift();
  const route = routePhrase(text, { items: ctx.items, lastSpoken: lastSpoken(), recentAi, now, lastActionAt: lastAction?.at ?? null });

  if (route.via === "device") {
    remember(text, alternatives, route.command, ctx);
    return { commands: [route.command], via: "device" };
  }
  if (route.via === "skip") return { commands: [] };

  if (route.via === "fix" && lastAction) {
    const wrong = lastAction;
    lastAction = null; // a second "no" shouldn't undo twice
    const undo = invertCommand(wrong.command);
    // Demo (no AI): undo what we can and ask again.
    if (isDemoId(ctx.recipeId)) return undo ? { commands: [undo], say: SORRY_AGAIN } : { commands: [], say: SORRY_UNCLEAR };
    recentAi.push({ text, at: now });
    onThinking?.(true);
    try {
      const fix = await askFix(text, wrong);
      if (!fix) return undo ? { commands: [undo], say: SORRY_AGAIN } : { commands: [], say: SORRY_UNCLEAR };
      const commands = [...(fix.undo && undo ? [undo] : []), ...(fix.command.type === "none" ? [] : [fix.command])];
      remember(wrong.said, wrong.alternatives, fix.command, wrong.ctx);
      return { commands, say: fix.reply || (commands.length ? undefined : SORRY_UNCLEAR), via: "fix" };
    } finally {
      onThinking?.(false);
    }
  }

  if (isDemoId(ctx.recipeId)) {
    onDemoMiss?.();
    return { commands: [] };
  }
  recentAi.push({ text, at: now });
  onThinking?.(true);
  try {
    const c = await understand(text, alternatives, ctx);
    remember(text, alternatives, c, ctx);
    return { commands: c.type === "none" ? [] : [c], via: "ai" };
  } finally {
    onThinking?.(false);
  }
}

async function post(body: unknown, ms: number): Promise<Record<string, unknown> | null> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch("/api/intent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ac.signal });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Asks the server what the cook meant (voice_intent, Claude Haiku). Short timeout; any failure means "do nothing". */
export async function understand(text: string, alternatives: string[], ctx: HearContext): Promise<VoiceCommand> {
  const j = await post({ text, alternatives: alternatives.filter((a) => a !== text), ...ctx }, 6000);
  return j ? fromIntent(j) : { type: "none" };
}

/** A correction: sends the first words, what the app did and the correction to the stronger model (voice_fix). */
async function askFix(text: string, wrong: NonNullable<typeof lastAction>) {
  const j = await post(
    { text, ...wrong.ctx, fix: { said: wrong.said, alternatives: wrong.alternatives.filter((a) => a !== wrong.said), did: JSON.stringify(wrong.command) } },
    9000,
  );
  if (!j) return null;
  return { command: fromIntent(j), undo: j.undo === true, reply: typeof j.reply === "string" ? j.reply.slice(0, 200) : "" };
}

/** When an undo moves to another stage page, the rest of the fix runs once that page's voice is ready. */
let pending: { result: HearResult; at: number } | null = null;
export function handOver(result: HearResult) {
  pending = { result, at: Date.now() };
}
export function takeHandOver(): HearResult | null {
  const p = pending;
  pending = null;
  return p && Date.now() - p.at < 10_000 ? p.result : null;
}
