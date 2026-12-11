"use client";
import { describeCommand, fromIntent, fromIntentAll, invertCommand, type VoiceCommand } from "@/lib/voice";
import { isDangling, routePhrase } from "@/lib/voiceRoute";
import { lastSpoken } from "@/lib/client/speech";

const recentAi: { text: string; at: number }[] = [];
/** The first half of a phrase a pause cut short ("I don't have"), waiting for the rest. */
let fragment: { text: string; at: number; stage: string } | null = null;

/** The last thing nex did because of something the cook said: kept so "no no, I meant…" can fix it. */
let lastAction: { said: string; alternatives: string[]; command: VoiceCommand; at: number; ctx: HearContext } | null = null;

/**
 * What the cook can see right now, so the AI understands "that one", "the next bit", "count it": the dish, the
 * page, the step (and the next), the ingredients with amounts, the buttons on screen and the current state.
 */
export interface ScreenContext {
  dish: string;
  page: string; // "Cook — step 3 of 6"
  now?: string | null; // the current step's text
  next?: string | null; // the next step, briefly
  steps?: string[]; // every step, short ("3. Heat ghee, add cumin"), so "the tadka step" can be found
  ingredients?: string[]; // "1 tsp cumin seeds"
  actions: string[]; // buttons and what voice can do here
  state?: string[]; // "serves 4", "units: cups", "version: Less oil", "timer 03:12 left", "whistles 1 of 3"
}

export interface HearContext {
  stage: string;
  recipeId?: string | null;
  step?: string | null;
  items?: string[];
  screen?: ScreenContext;
}

/** The last few exchanges ("next" → moved to step 3), so "again", "the other one" and "no, back" make sense. */
const recent: Array<{ said: string; did: string; at: number }> = [];
export function noteExchange(said: string, did: string) {
  recent.push({ said: said.slice(0, 120), did: did.slice(0, 160), at: Date.now() });
  while (recent.length > 4) recent.shift();
}
const recentExchanges = () => recent.filter((r) => Date.now() - r.at < 5 * 60_000).map((r) => `"${r.said}" → ${r.did}`);

/** What to do with a phrase: run these commands in order (an undo first, when fixing a mistake), then maybe say `say`. */
export interface HearResult {
  commands: VoiceCommand[];
  say?: string;
  /** Who decided: the free on-device rules can be escalated to the AI if the screen can't act on their answer. */
  via?: "device" | "ai" | "fix";
  /** The words finally used (OpenAI's, if Auto hearing re-heard the phrase; joined, if a pause split it). */
  heard?: string;
  /** The phrase stopped mid-thought ("I don't have…"): waiting a moment for the rest. */
  waiting?: boolean;
}

/** What nex is asked when the cook doesn't have an ingredient (the cheap "Ask nex" model answers). */
export const missingQuestion = (c: { query: string; said?: string }) =>
  c.said && c.said.toLowerCase() !== c.query.toLowerCase()
    ? `${c.said} (I don't have ${c.query}.) Can I skip it, or use what I have instead? Answer in one or two short sentences.`
    : `I don't have ${c.query}. Can I skip it, or what can I use instead? Answer in one or two short sentences.`;

/**
 * A rule matched but the screen couldn't act on it ("all dal ingredients" with no such item): ask the cheap AI
 * what was meant, within the same per-minute budget.
 */
export async function escalate(text: string, alternatives: string[], ctx: HearContext): Promise<VoiceCommand> {
  const now = Date.now();
  while (recentAi.length && now - recentAi[0].at > 60_000) recentAi.shift();
  if (recentAi.length >= 8) return { type: "none" };
  recentAi.push({ text, at: now });
  const c = await understand(text, alternatives, ctx);
  remember(text, alternatives, c, ctx);
  return c;
}

const SORRY_AGAIN = "Sorry about that! Undone. Could you say it again?";
const SORRY_UNCLEAR = "Sorry, I didn't catch what you wanted. Could you say it another way?";

/** Remembers the action and where it happened (an undo of "next" lands back there, so the fix needs that screen). */
const remember = (said: string, alternatives: string[], command: VoiceCommand, ctx: HearContext) => {
  lastAction = command.type === "none" ? lastAction : { said, alternatives, command, at: Date.now(), ctx };
};

/**
 * Every phrase the mic hears goes through the orchestrator (lib/voiceRoute.ts), which decides on the spot:
 * free on-device match, the cheap AI for what it can't place (with the whole screen as context), a stronger model
 * when the cook says nex got it wrong, or ignore (echo, filler, chatter, over budget). `onThinking` fires only while
 * an AI is asked. In Auto hearing, `retranscribe` asks OpenAI to re-hear the same audio when the free browser
 * transcript didn't make sense, before any AI tries to understand it.
 */
export async function hear(
  text: string,
  alternatives: string[],
  ctx: HearContext,
  onThinking?: (on: boolean) => void,
  opts: { retranscribe?: () => Promise<string | null> } = {},
): Promise<HearResult> {
  const now = Date.now();
  // A pause split the phrase ("I don't have" … "turmeric powder"): join it with what came just before.
  let stitched = false;
  if (fragment && now - fragment.at < 5000 && fragment.stage === ctx.stage) {
    text = `${fragment.text} ${text}`.trim();
    alternatives = [text];
    stitched = true;
  }
  fragment = null;
  if (isDangling(text)) {
    fragment = { text, at: now, stage: ctx.stage };
    return { commands: [], waiting: true, heard: text };
  }
  while (recentAi.length && now - recentAi[0].at > 60_000) recentAi.shift();
  const routeOf = (t: string) => routePhrase(t, { items: ctx.items, lastSpoken: lastSpoken(), recentAi, now: Date.now(), lastActionAt: lastAction?.at ?? null });
  let route = routeOf(text);

  // Auto hearing: the browser's words didn't make sense → re-hear the same audio with OpenAI (a few tenths of a cent).
  // Anything naming an ingredient is double-checked too: the browser hears "hing bhi nahi hai" as "dal bhi nahi hai",
  // which is a valid command, so acting on it unchecked does the wrong thing. "next" / "back" are trusted as heard.
  // (Not for a stitched phrase: the recording only holds its second half.)
  const namesSomething = route.via === "device" && ["check", "uncheck", "missing", "howMuch"].includes(route.command.type);
  if ((route.via === "ai" || route.via === "fix" || namesSomething) && opts.retranscribe && !stitched) {
    onThinking?.(true);
    const better = await opts.retranscribe().catch(() => null);
    onThinking?.(false);
    if (better && better.trim() && better.trim().toLowerCase() !== text.trim().toLowerCase()) {
      alternatives = [text, ...alternatives.filter((a) => a !== text)];
      text = better.trim();
      route = routeOf(text);
    }
  }

  const finish = (r: HearResult): HearResult => {
    if (r.commands.length || r.say) noteExchange(text, [...r.commands.map(describeCommand), r.say ? `said "${r.say}"` : ""].filter(Boolean).join("; "));
    return { ...r, heard: text };
  };

  if (route.via === "device") {
    remember(text, alternatives, route.command, ctx);
    return finish({ commands: [route.command], via: "device" });
  }
  if (route.via === "skip") return { commands: [] };

  if (route.via === "fix" && lastAction) {
    const wrong = lastAction;
    lastAction = null; // a second "no" shouldn't undo twice
    const undo = invertCommand(wrong.command);
    recentAi.push({ text, at: now });
    onThinking?.(true);
    try {
      const fix = await askFix(text, wrong);
      if (!fix) return finish(undo ? { commands: [undo], say: SORRY_AGAIN } : { commands: [], say: SORRY_UNCLEAR });
      const commands = [...(fix.undo && undo ? [undo] : []), ...(fix.command.type === "none" ? [] : [fix.command])];
      remember(wrong.said, wrong.alternatives, fix.command, wrong.ctx);
      return finish({ commands, say: fix.reply || (commands.length ? undefined : SORRY_UNCLEAR), via: "fix" });
    } finally {
      onThinking?.(false);
    }
  }

  recentAi.push({ text, at: now });
  onThinking?.(true);
  try {
    const cs = await understandAll(text, alternatives, ctx);
    // Safety net: "…everything else is ready" must also tick the rest, leaving out what the sentence is about.
    if (/\b(everything|all|baaki|sab)\s+(else|baaki|sab)?\s*(is\s+)?(ready|done|ho gaya)\b|\bhave everything else\b|\bbaaki sab\b/i.test(text) && !cs.some((c) => c.type === "checkAll")) {
      cs.push({ type: "checkAll", except: /\belse\b|\bbaaki\b|\bexcept\b/i.test(text) ? [text] : undefined });
    }
    if (cs[0]) remember(text, alternatives, cs[0], ctx);
    return finish({ commands: cs, via: "ai" });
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
  return (await understandAll(text, alternatives, ctx))[0] ?? { type: "none" };
}

/** Everything the sentence asks for (the AI can return a second action: "…and everything else is ready"). */
export async function understandAll(text: string, alternatives: string[], ctx: HearContext): Promise<VoiceCommand[]> {
  // The recent exchanges only go along when the cook refers back ("again", "that", "one more"): otherwise they
  // bias the model ("turn on the tv" right after a whistle is not another whistle).
  const refersBack = /\b(again|same|one more|another|other|that|this|it|those|them|no|nahi|phir|dobara|wahi|bhi|also|too|more)\b/i.test(text);
  const j = await post({ text, alternatives: alternatives.filter((a) => a !== text), ...ctx, recent: refersBack ? recentExchanges() : [] }, 7000);
  return j ? fromIntentAll(j as never) : [];
}

/** A correction: sends the first words, what the app did and the correction to the stronger model (voice_fix). */
async function askFix(text: string, wrong: NonNullable<typeof lastAction>) {
  const j = await post(
    { text, ...wrong.ctx, recent: recentExchanges(), fix: { said: wrong.said, alternatives: wrong.alternatives.filter((a) => a !== wrong.said), did: JSON.stringify(wrong.command) } },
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
