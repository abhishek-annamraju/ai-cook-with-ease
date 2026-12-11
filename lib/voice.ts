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
  | { type: "whistle" } // the pressure cooker whistled: count it
  | { type: "video" } // show the creator's video at this step
  | { type: "videoStop" } // close the step's clip
  | { type: "goto"; step?: number; stage?: "overview" | "ingredients" | "prep" | "cook" }
  | { type: "ask"; question: string }
  | { type: "stopListening" }
  | { type: "scroll"; dir: "down" | "up" } // hands-free: messy hands can't scroll
  // actions + settings (hands-free beyond next/back)
  | { type: "check"; query: string; more?: string[] } // "got jeera and haldi" → query jeera, more [haldi]
  | { type: "uncheck"; query: string; more?: string[] }
  | { type: "missing"; query: string; said?: string } // "I don't have hing" → untick it and ask nex for a swap (or whether to skip it)
  | { type: "checkAll"; except?: string[] } // "everything else is ready" → all but what they named
  | { type: "servings"; n: number }
  | { type: "scale"; factor: number }
  | { type: "units"; system: "indian" | "metric" | "us" }
  | { type: "modifier"; id?: ModifierWord; more?: ModifierWord[]; custom?: string } // one or more versions, plus any wish without a chip
  | { type: "modifierOff" }
  | { type: "setting"; key: "talkLess" | "simpleSteps" | "voiceOn"; value: boolean }
  | { type: "none" };

/** Spoken names for the "Make it my way" options (ids match lib/ai/prompts/modifier.ts). */
const MODIFIER_WORDS = {
  less_oil: ["less oil", "kam tel", "low oil", "less ghee"],
  healthier: ["healthier", "make it healthy", "healthy version"],
  less_spicy: ["less spicy", "kam teekha", "kam tikha", "mild", "not spicy"],
  vrat: ["vrat", "fasting", "upvas", "navratri"],
  ghar_ka: ["ghar ka", "gharelu", "homely", "home style", "homestyle", "homemade", "home made", "simple", "simpler", "everyday", "only and simple"],
  restaurant: ["restaurant style", "restaurant"],
  no_onion_garlic: ["no onion", "without onion", "no garlic", "bina pyaaz", "bina pyaz"],
  jain: ["jain"],
  abroad: ["abroad", "cooking abroad", "supermarket"],
} as const;
export type ModifierWord = keyof typeof MODIFIER_WORDS;

const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10,
};
const toNum = (w: string) => (/^\d+$/.test(w) ? Number(w) : NUM_WORDS[w] ?? null);
const NOT_A_THING = new Set(["all", "it", "that", "this", "step", "everything", "sab", "the step", "cooking", "i'm", "im", "i am", "we're", "we are", "you", "we", "i", "this step", "that step", "all of it"]);

const has = (s: string, words: string[]) => words.some((w) => new RegExp(`(^|\\s)${w}(\\s|$|[?.!,])`, "i").test(s));

export function parseCommand(raw: string): VoiceCommand {
  const s = raw.toLowerCase().replace(/[।]/g, " ").replace(/(\w)-(min|minute|minutes|second|seconds)\b/g, "$1 $2").replace(/\s+/g, " ").trim();
  if (!s) return { type: "none" };

  // "nex, …" → a question for nex. Speech engines often hear "nex" as "next", so with "next" we also need
  // the rest to read like a question — "next step please" still means next.
  const wake = s.match(/^(?:hey |ok |hi )?(nex|necks|nix|next)[\s,]+(.+)$/i);
  const isQuestion = (q: string) => /^(how|what|why|when|where|which|can|could|should|is|are|do|does|will|tell|explain|kya|kitna|kitni|kaise|kab|batao|bata)\b/i.test(q) || q.endsWith("?");
  const nex = wake && (wake[1].toLowerCase() !== "next" || isQuestion(wake[2])) ? wake : null;
  if (nex && /\b(too much salt|too salty|namak zyada|zyada namak|burn(t|ing)?|jal gaya|jal gayi|galti|mistake)\b/i.test(nex[2])) return { type: "rescue" };
  if (nex && nex[2].split(" ").length > 2) return { type: "ask", question: nex[2] };
  const action = parseAction(s);
  if (action) return action;

  // "Scroll down" / "neeche jao": before the video rule, which also listens for "dikhao".
  if (/\b(scroll( down| up)?|(neeche|niche|upar|oopar) (jao|karo|dikhao|scroll)|show (me )?more|see more|aur dikhao)\b/.test(s))
    return { type: "scroll", dir: /\b(up|upar|oopar)\b/.test(s) ? "up" : "down" };
  // Buttons on screen, by voice: go to a step or a page, count a whistle, watch the video.
  const wc = s.split(" ").length;
  const stepM = s.match(/^(?:(?:go|jump|take me|move|skip)\s+(?:back\s+)?to\s+|show\s+(?:me\s+)?)?step\s+(\w+)$/);
  if (stepM && toNum(stepM[1])) return { type: "goto", step: toNum(stepM[1])! };
  // A named place: "back to the cutting part", "take me to the shopping list", "go to the versions".
  const pageM = s.match(/\b(?:go|jump|take me|move|back|show me)\s+(?:back\s+)?to\s+(?:the\s+)?(overview|start|beginning|versions?|ingredients?|list|shopping|prep|preparation|prepare|chopping|cutting|cooking|cook mode|cook)\b/);
  if (pageM) {
    const w = pageM[1];
    return {
      type: "goto",
      stage: /^(ingredient|list|shopping)/.test(w) ? "ingredients" : /^(prep|chopping|cutting)/.test(w) ? "prep" : /^cook/.test(w) ? "cook" : "overview",
    };
  }
  if (/\b(whistle|whistles|seeti|siti|सीटी)\b/.test(s) && !isQuestion(s) && (wc <= 3 || /\b(one|ek|1|another|aur|heard|came|aayi|ayi|hui|count|gayi|blew|went)\b/.test(s))) return { type: "whistle" };
  if (wc <= 6 && /\b(video|clip)\b/.test(s) && /\b(stop|close|band|pause|hide|enough)\b/.test(s)) return { type: "videoStop" };
  if (wc <= 6 && /\b(video|clip|watch|dikhao|show me|show me how|play it|play that)\b/.test(s) && !/\b(stop|close|band)\b/.test(s)) return { type: "video" };

  // timers first: "add 2 more minutes", "do minute aur", "2 minute aur badhao", "timer shuru"
  if (/(add|more|aur|और|extra|badhao|plus|\bset\b)/i.test(s)) {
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
  // "wait" alone pauses; "wait for 3 whistles" is cooking talk, not a command.
  if (has(s, ["ruko", "pause", "रुको", "thehro", "stop timer", "stop the timer", "timer band"]) || /^(?:wait|ruko|hold on)(?: a (?:sec|second|minute))?$/.test(s)) return { type: "timerPause" };
  if (has(s, ["stop listening", "chup", "mic off", "बंद करो"])) return { type: "stopListening" };

  if (has(s, ["help", "bachao", "mistake", "galti", "गलती", "burnt", "jal gaya", "jal gayi", "too salty", "namak zyada"])) return { type: "rescue" };
  if (has(s, ["how much", "kitna", "kitni", "kitne", "कितना", "कितनी", "quantity"])) {
    const q = s.replace(/how much|kitna|kitni|kitne|कितना|कितनी|quantity|daalna hai|dalna hai|chahiye|of|is|the|\?/gi, " ").replace(/\s+/g, " ").trim();
    return { type: "howMuch", query: q || null };
  }
  if (has(s, ["ingredients", "saamaan", "samaan", "सामान", "list"]) || /\b(what do i need|what('?s| is) left|kya kya chahiye|kya chahiye)\b/.test(s)) return { type: "ingredients" };
  // "what do I do (now)?" means "tell me this step again", not "skip ahead".
  if (/\b(what do i do|what should i do|where were we|what was i doing|kya karna hai|ab kya karu|ab kya karun)\b/.test(s)) return { type: "repeat" };
  if (
    has(s, ["next", "agla", "agli", "aage", "aagey", "age badho", "done", "ho gaya", "ho gayi", "हो गया", "अगला", "आगे", "continue", "okay next",
      "go ahead", "let's go", "lets go", "let us go", "move on", "moving on", "proceed", "carry on", "keep going", "go on", "what's next", "whats next",
      "what next", "next one", "finished", "ready", "chalo", "chalein", "chaliye", "aage chalo", "aage badho", "kar liya", "ho chuka", "bas"])
  )
    return { type: "next" };
  if (has(s, ["back", "previous", "peeche", "piche", "pichla", "pichhla", "पीछे", "पिछला", "go back"])) return { type: "back" };
  if (has(s, ["repeat", "again", "dobara", "dobaara", "phir se", "fir se", "दोबारा", "फिर से", "say again", "what"])) return { type: "repeat" };
  if (nex) return { type: "ask", question: nex[2] };
  return { type: "none" };
}

/** "jeera and haldi, the ghee" → first + the rest (single items stay single). */
function splitItems(text: string): { query: string; more?: string[] } {
  const parts = text.split(/\s*(?:,|\band\b|\baur\b|&)\s*/).map((p) => p.replace(/^the\s+/, "").trim()).filter(Boolean);
  return parts.length > 1 ? { query: parts[0], more: parts.slice(1) } : { query: text };
}

/** Hands-free actions and settings: tick ingredients, servings, units, personal versions, talk less… */
function parseAction(s: string): VoiceCommand | null {
  if (/\b(help|bachao|mistake|galti|burnt|jal gay|too salty|namak zyada)/.test(s)) return null; // Help! wins
  const words = s.split(" ");
  // servings: "serves 6", "make it for 6", "6 people", "for 4 log"; or "double it", "half"
  const sv =
    s.match(/\b(?:serves?|servings?|make it for|make for|cook for|banao)\s+(\w+)/) ??
    s.match(/\b(\w+)\s+(?:people|persons|servings|log|logon|logo)\b/);
  // "cook for 30 minutes" / "for 3 whistles" are times, not servings (nex's own words can reach the mic, too).
  const afterNum = sv ? s.slice(s.indexOf(sv[0]) + sv[0].length).trim().split(" ")[0] ?? "" : "";
  const isMeasure = /^(min|mins|minute|minutes|sec|secs|second|seconds|hour|hours|ghante|minat|whistles?|seeti|cups?|katori|tsp|tbsp|spoons?|grams?|ml|times)$/.test(afterNum);
  const n = sv && !isMeasure ? toNum(sv[1]) : null;
  if (n && n > 0 && n <= 20) return { type: "servings", n };
  if (/\b(double|twice|dugna)\b/.test(s)) return { type: "scale", factor: 2 };
  if (/\b(triple|teen guna)\b/.test(s)) return { type: "scale", factor: 3 };
  if (/\b(half|halve|aadha)\b/.test(s) && words.length <= 4) return { type: "scale", factor: 0.5 };
  // units (short phrases only, so "1 katori dal" questions aren't caught)
  if (words.length <= 4 && !/\d|\b(one|two|three|four|five|ek|do|teen|char|aadha)\b/.test(s)) {
    if (/\b(grams?|metric|ml)\b/.test(s)) return { type: "units", system: "metric" };
    if (/\b(cups?|us units|american)\b/.test(s)) return { type: "units", system: "us" };
    if (/\b(katori|chammach|indian units|spoons)\b/.test(s)) return { type: "units", system: "indian" };
  }
  // settings
  if (/\b(talk less|less talking|kam bolo|be brief|shorter)\b/.test(s)) return { type: "setting", key: "talkLess", value: true };
  if (/\b(talk more|more detail|explain more)\b/.test(s)) return { type: "setting", key: "talkLess", value: false };
  if (/\b(simple words|simpler words|easy words)\b/.test(s)) return { type: "setting", key: "simpleSteps", value: true };
  if (/\b(creator'?s words|exact words|original words)\b/.test(s)) return { type: "setting", key: "simpleSteps", value: false };
  if (/\b(stop reading|don'?t read|mute|read aloud off|quiet)\b/.test(s)) return { type: "setting", key: "voiceOn", value: false };
  if (/\b(read aloud|read to me|unmute|speak)\b/.test(s)) return { type: "setting", key: "voiceOn", value: true };
  // personal versions
  if (/\b(original|undo|reset|as it was)\b/.test(s)) return { type: "modifierOff" };
  // "bina aniyan aur garlic ke", "lehsun pyaaz ke bina", "without garlic": the speech engine spells onion many ways.
  const OG = "(?:onions?|aniyan|anian|onian|pyaa?z|pyaj|kanda|garlic|lehsu?n|lahsu?n|lasun|lehsan)";
  // Every version asked for, not just the first ("less oily, less spicy and no garlic" → all three).
  const ids = new Set<ModifierWord>();
  if (new RegExp(`\\b(?:bina|without|skip|minus)\\b.*\\b${OG}\\b|\\bno ${OG}\\b|\\b${OG}\\b.*\\b(?:ke bina|bina|without|mat daalo|mat dalo|free)\\b`).test(s)) ids.add("no_onion_garlic");
  for (const [id, list] of Object.entries(MODIFIER_WORDS)) if (list.some((w) => s.includes(w))) ids.add(id as ModifierWord);
  if (ids.size) {
    const [id, ...more] = [...ids];
    return more.length ? { type: "modifier", id, more } : { type: "modifier", id };
  }
  // "Everything ELSE is ready": what's excluded depends on what they just said — the AI (with the screen) decides.
  if (/\b(everything|all|sab|baaki)\s+(else|aur|sab)\b|\bbaaki sab\b|\bexcept\b|\bexcept for\b|\bsiwa(y)?\b/.test(s) && /\b(ready|done|ho gaya|hai|have|got)\b/.test(s)) return { type: "none" };
  // ticking things off
  const grp = s.match(/\b(?:everything|all (?:the )?(?:things|ingredients|items|stuff)|sab kuch|saara saman|saari cheezein)\s+(?:for|of|in)\s+(?:the\s+)?(.+?)$/);
  if (grp && !NOT_A_THING.has(grp[1])) return { type: "check", query: `all ${grp[1]}` };
  if (/\b(i have everything|got everything|have everything|everything is ready|all ready|all gathered|all done|sab hai|sab mil gaya|sab ready|sab ho gaya)\b/.test(s)) return { type: "checkAll" };
  let m = s.match(/^(?:untick|uncheck|remove|unmark)\s+(?:the\s+)?(.+)$/);
  if (m && !NOT_A_THING.has(m[1])) return { type: "uncheck", ...splitItems(m[1]) };
  // Not having something is different from unticking it: nex suggests a swap or says it can be skipped.
  m =
    s.match(/^(?:i (?:do not|don'?t) have|(?:i )?don'?t have|i have no|no|we'?re out of|i'?m out of|out of|i ran out of|ran out of)\s+(?:any\s+)?(?:the\s+)?(.+?)(?:\s+(?:at home|today|right now))?$/) ??
    s.match(/^(?:the\s+)?(.+?)\s+(?:nahi hai|nahin hai|nahi he|nahi|nahin|नहीं है|नही है|नहीं|is missing|missing|khatam ho gaya|khatam ho gayi|khatam hai|is finished|is over)$/);
  if (m && !NOT_A_THING.has(m[1])) return { type: "missing", query: m[1].replace(/\s+(bhi|also|too|bilkul|toh|to)$/i, ""), said: s }; // "hing bhi nahi hai" → hing
  m = s.match(/^(?:got|i'?ve got|i have|have|tick|check|added|taken|le liya|liya|mil gaya|(?:i'?ve |i )?(?:put out|took out|taken out|laid out|kept|set out|got out))\s+(?:the\s+)?(.+)$/) ?? s.match(/^(?:the\s+)?(.+?)\s+(?:are\s+|is\s+)?(?:done|ready|ticked|ho gaya|ho gayi|mil gaya|le liya)$/);
  if (m && !NOT_A_THING.has(m[1]) && !/^(next|agla|timer|step \d+)$/.test(m[1])) return { type: "check", ...splitItems(m[1]) };
  return null;
}

/** The AI's answer (voice_intent.v1) → the same command type the on-device parser produces. Anything odd → none. */
export function fromIntent(o: {
  action?: string;
  item?: string | null;
  items?: string[] | null;
  number?: number | null;
  units?: string | null;
  modifier?: string | null;
  setting?: string | null;
  settingOn?: boolean | null;
  question?: string | null;
} | null): VoiceCommand {
  if (!o?.action) return { type: "none" };
  const n = typeof o.number === "number" && Number.isFinite(o.number) && o.number > 0 ? o.number : null;
  switch (o.action) {
    case "checkAll": {
      const ex = (o as { except?: unknown }).except;
      const except = Array.isArray(ex) ? ex.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, 10) : [];
      return except.length ? { type: "checkAll", except } : { type: "checkAll" };
    }
    case "next": case "back": case "repeat": case "modifierOff": case "timerStart": case "timerPause": case "rescue": case "ingredients": case "whistle": case "video":
      return { type: o.action } as VoiceCommand;
    case "goto": {
      const st = (o as { stage?: string | null }).stage;
      if (st === "overview" || st === "ingredients" || st === "prep" || st === "cook") return { type: "goto", stage: st };
      return n && n <= 60 ? { type: "goto", step: Math.round(n) } : { type: "none" };
    }
    case "howMuch":
      return { type: "howMuch", query: o.item ?? null };
    case "missing":
      return o.item?.trim() ? { type: "missing", query: o.item.trim().replace(/\s*[([].*$/, ""), ...(o.question?.trim() ? { said: o.question.trim() } : {}) } : { type: "none" };
    case "check": case "uncheck": {
      const all = [o.item, ...(o.items ?? [])].filter((x): x is string => typeof x === "string" && x.trim().length > 0);
      const uniq = [...new Set(all)];
      return uniq.length ? { type: o.action, query: uniq[0], ...(uniq.length > 1 ? { more: uniq.slice(1) } : {}) } : { type: "none" };
    }
    case "servings":
      return n && n <= 50 ? { type: "servings", n: Math.round(n) } : { type: "none" };
    case "scale":
      return n && n <= 10 ? { type: "scale", factor: n } : { type: "none" };
    case "timerAdd":
      return n && n <= 120 ? { type: "timerAdd", minutes: n } : { type: "none" };
    case "units":
      return o.units === "indian" || o.units === "metric" || o.units === "us" ? { type: "units", system: o.units } : { type: "none" };
    case "modifier": {
      const listed = [o.modifier, ...((o as { modifiers?: unknown }).modifiers instanceof Array ? ((o as { modifiers: unknown[] }).modifiers as unknown[]) : [])];
      const ids = [...new Set(listed.filter((m): m is ModifierWord => typeof m === "string" && m in MODIFIER_WORDS))];
      const custom = typeof (o as { custom?: unknown }).custom === "string" ? ((o as { custom: string }).custom.trim().slice(0, 200) || undefined) : undefined;
      if (!ids.length && !custom) return { type: "none" };
      const [id, ...more] = ids;
      return { type: "modifier", ...(id ? { id } : {}), ...(more.length ? { more } : {}), ...(custom ? { custom } : {}) };
    }
    case "setting":
      return (o.setting === "talkLess" || o.setting === "simpleSteps" || o.setting === "voiceOn") && typeof o.settingOn === "boolean"
        ? { type: "setting", key: o.setting, value: o.settingOn }
        : { type: "none" };
    case "ask":
      return o.question?.trim() ? { type: "ask", question: o.question.trim() } : { type: "none" };
    default:
      return { type: "none" };
  }
}

/** Worth asking the AI about? Skip one-word noise and things the parser already understood. */
export const worthUnderstanding = (text: string) => text.trim().split(/\s+/).length >= 2 && text.length <= 200;

/** The speech engine gives a few guesses per phrase; use the first that is a real command ("homely" over "only"). */
export function pickCommand(alternatives: string[]): string {
  return alternatives.find((a) => parseCommand(a).type !== "none") ?? alternatives[0] ?? "";
}

/** Finds the ingredient the cook is asking about ("kitna jeera?" → cumin). */
export function matchIngredient<T extends { name: string; nameEn: string; canonical: string; nameHi?: string | null; nameSaid?: string | null }>(query: string | null, list: T[]): T | null {
  if (!query) return null;
  const q = query.toLowerCase();
  return (
    list.find((i) => [i.name, i.nameEn, i.canonical, i.nameHi ?? "", i.nameSaid ?? ""].some((n) => n && (q.includes(n.toLowerCase()) || n.toLowerCase().includes(q)))) ??
    list.find((i) => [i.name, i.nameEn, i.canonical, i.nameSaid ?? ""].some((n) => n && n.toLowerCase().split(" ").some((w) => w.length > 2 && q.includes(w)))) ??
    null
  );
}

/**
 * Is the cook telling nex it got the last action wrong? Only checked right after an action (see voiceRoute).
 * Strong signals always count; a bare leading "no"/"nahi" counts only when the rest isn't a command itself
 * ("no onion" is a version request, not a correction).
 */
const STRONG_FIX = /^(?:(?:no+|nope|nahi+n?|na|arre|arey|oops|wait|sorry)[\s,!.]+)*(?:no+|nahi+n?)?[\s,!.]*(?:no+ no+|nahi+n? nahi+n?|not that|not this|that'?s wrong|that'?s not (?:what|it|right)|wrong|galat|i said|i meant|i did ?n'?t (?:say|mean|want|ask)|mera matlab|maine (?:.+ )?(?:bola|kaha)|undo(?: that)?|why did you|that was wrong|you got it wrong)\b/;
export function isCorrection(raw: string): boolean {
  const s = raw.toLowerCase().replace(/\s+/g, " ").trim();
  if (STRONG_FIX.test(s)) return true;
  const m = s.match(/^(?:no+|nope|nahi+n?)[\s,!.]+(.+)$/);
  return Boolean(m && m[1].split(" ").length >= 2 && parseCommand(s).type === "none");
}

/** The action that reverses `c`, where there is a clear one (used when the cook says nex got it wrong). */
export function invertCommand(c: VoiceCommand): VoiceCommand | null {
  switch (c.type) {
    case "next":
      return { type: "back" };
    case "back":
      return { type: "next" };
    case "check":
      return { ...c, type: "uncheck" };
    case "uncheck":
      return { ...c, type: "check" };
    case "modifier":
      return { type: "modifierOff" };
    case "setting":
      return { ...c, value: !c.value };
    case "timerStart":
      return { type: "timerPause" };
    default:
      return null;
  }
}

/** A few words on what the app did, for the AI's short memory of the conversation ("ticked cumin"). */
export function describeCommand(c: VoiceCommand): string {
  switch (c.type) {
    case "next": return "moved forward";
    case "back": return "went back";
    case "repeat": return "repeated the step";
    case "check": return `ticked ${[c.query, ...(c.more ?? [])].join(", ")}`;
    case "uncheck": return `unticked ${[c.query, ...(c.more ?? [])].join(", ")}`;
    case "missing": return `noted ${c.query} is missing and asked nex for a swap`;
    case "checkAll": return "ticked everything";
    case "servings": return `set servings to ${c.n}`;
    case "scale": return `scaled amounts ×${c.factor}`;
    case "units": return `switched units to ${c.system}`;
    case "modifier": return `applied ${[c.id, ...(c.more ?? [])].filter(Boolean).join(" + ")}${c.custom ? ` + "${c.custom}"` : ""}`;
    case "modifierOff": return "went back to the original recipe";
    case "setting": return `turned ${c.key} ${c.value ? "on" : "off"}`;
    case "timerStart": return "started the timer";
    case "timerPause": return "paused the timer";
    case "timerAdd": return `added ${c.minutes} min to the timer`;
    case "ask": return `asked nex: ${c.question.slice(0, 80)}`;
    case "rescue": return "opened Help";
    case "howMuch": return `told the amount of ${c.query ?? "an ingredient"}`;
    case "ingredients": return "read the ingredient list";
    case "whistle": return "counted a whistle";
    case "video": return "opened the video";
    case "goto": return c.step ? `went to step ${c.step}` : `went to the ${c.stage} page`;
    default: return c.type;
  }
}

/** The AI may return a second action in the same sentence ("…and everything else is ready" → also tick the rest). */
export function fromIntentAll(o: Parameters<typeof fromIntent>[0] & { then?: string | null; except?: string[] }): VoiceCommand[] {
  const first = fromIntent(o);
  const out: VoiceCommand[] = first.type === "none" ? [] : [first];
  if (o?.then === "checkAll" && first.type !== "checkAll") out.push(fromIntent({ action: "checkAll", except: o.except } as never));
  else if (o?.then === "next" && first.type !== "next") out.push({ type: "next" });
  return out;
}
