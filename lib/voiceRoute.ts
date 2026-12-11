import { isCorrection, parseCommand, type VoiceCommand } from "./voice";

/**
 * The voice orchestrator: for every phrase the mic hears, decide on the spot who handles it.
 *  - "device": the free on-device matcher is sure (next, chalo, got the jeera, serves 6…). No network, no cost.
 *  - "ai":     it isn't, and the phrase looks like it was meant for nex → ask Claude Haiku (~$0.0001).
 *  - "fix":    right after an action, the cook says it was wrong ("no no, I meant…") → a stronger model works out
 *              what they wanted and whether to undo (Voice corrections in the admin).
 *  - "skip":   it isn't meant for nex at all (nex's own voice echoing back, "hmm", a repeat, chatter, over budget).
 * Pure and synchronous, so it is unit-tested and costs nothing to run on every phrase.
 */
export type Route =
  | { via: "device"; command: VoiceCommand; reason: string }
  | { via: "ai"; reason: string }
  | { via: "fix"; reason: string }
  | { via: "skip"; reason: string };

export interface RouteContext {
  /** Names of things on screen (ingredients, prep tasks, version labels). */
  items?: string[];
  /** What nex said last, and when: the mic can hear the speaker. */
  lastSpoken?: { text: string; at: number } | null;
  /** Phrases recently sent to the AI, to avoid paying twice for the same words. */
  recentAi?: { text: string; at: number }[];
  /** When nex last acted on something the cook said (corrections only count soon after). */
  lastActionAt?: number | null;
  /** Max AI calls per rolling minute. */
  budgetPerMinute?: number;
  now?: number;
}

const FILLER = new Set(
  "ok okay okey hmm hm um umm uh uhh ah oh yeah yes yep no nope haan han ha accha acha achha theek thik hai hello hi hey so right alright well the a and oh wow nice good great cool".split(" "),
);
const words = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").split(/\s+/).filter(Boolean);
const norm = (t: string) => words(t).join(" ");

/** Share of the heard words that nex just said: high means the mic picked up nex's own voice. */
export function echoOf(heard: string, spoken: string): number {
  const h = words(heard);
  if (!h.length) return 0;
  const s = new Set(words(spoken));
  return h.filter((w) => s.has(w)).length / h.length;
}

/** Does the query name anything on screen? ("the cumin" vs "jeera (cumin)": loose word match.) */
export function namesSomething(query: string, items: string[]): boolean {
  const q = words(query).filter((w) => w.length > 2);
  if (!q.length) return false;
  const same = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4)); // chop ~ chopping
  return items.some((item) => words(item).some((iw) => iw.length > 2 && q.some((w) => same(w, iw))));
}

export function routePhrase(heard: string, ctx: RouteContext = {}): Route {
  const now = ctx.now ?? Date.now();
  const text = heard.trim();
  const w = words(text);
  if (!w.length) return { via: "skip", reason: "silence" };

  // nex's own voice coming back through the mic. The mic is paused while nex talks, so an echo can only arrive
  // in the moment after: a longer window would drop the cook repeating what nex just suggested ("what do I need?").
  if (ctx.lastSpoken && now - ctx.lastSpoken.at < 2_500 && w.length >= 3 && echoOf(text, ctx.lastSpoken.text) >= 0.7) {
    return { via: "skip", reason: "echo of nex" };
  }

  // "No no, not that" right after nex did something: the cook is correcting it.
  if (ctx.lastActionAt && now - ctx.lastActionAt < 30_000 && isCorrection(text)) {
    const recent = (ctx.recentAi ?? []).filter((r) => now - r.at < 60_000);
    if (recent.length >= (ctx.budgetPerMinute ?? 8)) return { via: "skip", reason: "AI budget for this minute used" };
    return { via: "fix", reason: "correction" };
  }

  // Very long = people talking to each other, not to nex (a stray "next" or "again" inside must not fire).
  if (w.length > 30) return { via: "skip", reason: "too long (likely a conversation)" };

  const local = parseCommand(text);
  if (local.type !== "none") {
    // A command word buried in a long sentence: let the AI confirm it was meant for nex.
    if (w.length > 14 && local.type !== "ask") return { via: "ai", reason: "long phrase, confirm" };
    // TV and family chatter: "coming up NEXT after the break", "homework HO GAYA kya?". A navigation word in the
    // middle of a 5+ word phrase, or asked as a question, isn't the cook talking to nex: let the AI confirm.
    if (local.type === "next" || local.type === "back" || local.type === "repeat") {
      const edge = [w.slice(0, 2).join(" "), w.slice(0, 1).join(" "), w.slice(-2).join(" "), w.slice(-1).join(" ")].some((x) => parseCommand(x).type === local.type);
      if (w.length >= 5 && !edge) return { via: "ai", reason: "command word mid-sentence, confirm" };
      if (/\b(next on|up next|coming up|next week|next time|next year)\b/i.test(text)) return { via: "ai", reason: "sounds like TV or chatter, confirm" };
      if (local.type === "next" && w.length >= 3 && /\b(kya|na)$|\?$/.test(text.toLowerCase().trim())) return { via: "ai", reason: "a question, confirm" };
    }
    // "Got the cumin" when the screen says "jeera": the device can't link them, the AI can.
    if ((local.type === "check" || local.type === "uncheck") && ctx.items?.length && ![local.query, ...(local.more ?? [])].some((q) => namesSomething(q, ctx.items!))) {
      return { via: "ai", reason: "item not on screen" };
    }
    return { via: "device", command: local, reason: "known phrase" };
  }

  if (w.length < 2) return { via: "skip", reason: "too short" };
  if (w.every((x) => FILLER.has(x))) return { via: "skip", reason: "filler" };
  const recent = (ctx.recentAi ?? []).filter((r) => now - r.at < 60_000);
  if (recent.some((r) => norm(r.text) === norm(text) && now - r.at < 10_000)) return { via: "skip", reason: "just asked" };
  if (recent.length >= (ctx.budgetPerMinute ?? 8)) return { via: "skip", reason: "AI budget for this minute used" };

  return { via: "ai", reason: "not a known phrase" };
}

/**
 * Does the phrase stop mid-thought? A pause in "I don't have … turmeric powder" splits it in two, so a phrase
 * ending like this waits a few seconds for the rest instead of being acted on (or thrown away) on its own.
 */
const DANGLING_END = /\b(i|i'm|im|we|you|don'?t|do not|have|has|got|add|put|use|the|a|an|of|for|with|some|more|how|what|where|which|when|and|or|but|is|are|it's|to|aur|ka|ki|ke|ko|mein|mere|mera|paas|kya|kitna|kitni|bhi)$/i;
export function isDangling(text: string): boolean {
  const t = text.trim().replace(/[,…-]+$/, "");
  if (!t || /[.?!।]$/.test(t)) return false;
  const w = t.split(/\s+/);
  if (w.length === 1 && /^(next|back|repeat|stop|wait|done|yes|no|ok|okay|agla|peeche|dobara|ruko|help)$/i.test(t)) return false;
  return DANGLING_END.test(t) || /\bhow (much|many)$/i.test(t);
}
