/**
 * Voice commands for messy hands. English, Hinglish and Devanagari. Pure function — easy to test.
 * Idea credited to the Rasoi project (MIT) as described in our brief — no code copied; see docs/THIRD_PARTY.md.
 */
import { parseQuantity } from "@/lib/units";

export type VoiceCommand =
  | { type: "next" }
  | { type: "back" }
  | { type: "repeat" }
  | { type: "howMuch"; query: string | null }
  | { type: "timerStart" }
  | { type: "timerPause" }
  | { type: "timerAdd"; minutes: number }
  | { type: "ingredients" }
  | { type: "rescue" }
  | { type: "ask"; question: string }
  | { type: "stopListening" }
  | { type: "none" };

const has = (s: string, words: string[]) => words.some((w) => new RegExp(`(^|\\s)${w}(\\s|$|[?.!,])`, "i").test(s));

export function parseCommand(raw: string): VoiceCommand {
  const s = raw.toLowerCase().replace(/[।]/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return { type: "none" };

  // "nex, ..." → a question for Dadi (unless it's clearly a navigation word)
  // "nex, …" → a question for nex. Speech engines often hear "nex" as "next", so with "next" we also need
  // the rest to read like a question — "next step please" still means next.
  const wake = s.match(/^(?:hey |ok |hi )?(nex|necks|nix|next)[\s,]+(.+)$/i);
  const isQuestion = (q: string) => /^(how|what|why|when|where|which|can|could|should|is|are|do|does|will|kya|kitna|kitni|kaise|kab)\b/i.test(q) || q.endsWith("?");
  const nex = wake && (wake[1].toLowerCase() !== "next" || isQuestion(wake[2])) ? wake : null;
  if (nex && nex[2].split(" ").length > 2) return { type: "ask", question: nex[2] };

  // timers first: "add 2 more minutes", "do minute aur", "2 minute aur badhao", "timer shuru"
  if (/(add|more|aur|और|extra|badhao|plus)/i.test(s)) {
    const toks = s.replace(/[?.!,]/g, "").split(" ");
    const mi = toks.findIndex((t) => /^(min|mins|minute|minutes|मिनट)$/.test(t));
    if (mi > 0) {
      let j = mi - 1;
      while (j > 0 && /^(more|aur|और|extra)$/.test(toks[j])) j--;
      const v = parseQuantity(toks[j]).value;
      if (v && v > 0 && v <= 120) return { type: "timerAdd", minutes: v };
    }
  }
  if (/(timer|टाइमर)/i.test(s) && has(s, ["start", "shuru", "chalu", "chalao", "laga", "lagao", "शुरू", "on"])) return { type: "timerStart" };
  if (has(s, ["ruko", "pause", "रुको", "thehro", "wait", "stop timer", "timer band"])) return { type: "timerPause" };
  if (has(s, ["stop listening", "chup", "mic off", "बंद करो"])) return { type: "stopListening" };

  if (has(s, ["help", "bachao", "mistake", "galti", "गलती", "burnt", "jal gaya", "jal gayi", "too salty", "namak zyada"])) return { type: "rescue" };
  if (has(s, ["how much", "kitna", "kitni", "kitne", "कितना", "कितनी", "quantity"])) {
    const q = s.replace(/how much|kitna|kitni|kitne|कितना|कितनी|quantity|daalna hai|dalna hai|chahiye|of|is|the|\?/gi, " ").replace(/\s+/g, " ").trim();
    return { type: "howMuch", query: q || null };
  }
  if (has(s, ["ingredients", "saamaan", "samaan", "सामान", "list"])) return { type: "ingredients" };
  if (has(s, ["next", "agla", "agli", "aage", "aagey", "age badho", "done", "ho gaya", "ho gayi", "हो गया", "अगला", "आगे", "continue", "okay next"])) return { type: "next" };
  if (has(s, ["back", "previous", "peeche", "piche", "pichla", "pichhla", "पीछे", "पिछला", "go back"])) return { type: "back" };
  if (has(s, ["repeat", "again", "dobara", "dobaara", "phir se", "fir se", "दोबारा", "फिर से", "say again", "what"])) return { type: "repeat" };
  if (nex) return { type: "ask", question: nex[2] };
  return { type: "none" };
}

/** Finds the ingredient the cook is asking about ("kitna jeera?" → cumin). */
export function matchIngredient<T extends { name: string; nameEn: string; canonical: string; nameHi?: string | null }>(query: string | null, list: T[]): T | null {
  if (!query) return null;
  const q = query.toLowerCase();
  return (
    list.find((i) => [i.name, i.nameEn, i.canonical, i.nameHi ?? ""].some((n) => n && (q.includes(n.toLowerCase()) || n.toLowerCase().includes(q)))) ??
    list.find((i) => [i.name, i.nameEn, i.canonical].some((n) => n.toLowerCase().split(" ").some((w) => w.length > 2 && q.includes(w)))) ??
    null
  );
}
