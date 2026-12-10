/**
 * nex — the cooking companion. 75 poses (public/nex/*.webp) grouped into moods, and the rules that pick
 * the right one for the moment: greeting, each import stage, each cooking technique, mistakes, success.
 * Pure (no React), so it's testable and the same pose renders on server and client.
 */
import type { Step, VisualCueId } from "@/lib/types";

export const POSES = {
  // everyday
  idle: ["neutral", "steady"],
  hello: ["wave-hello", "hello-hand"],
  bye: ["waving-bye"],
  happy: ["happy", "delighted", "ok-wink"],
  excited: ["sparkle-excited", "excited-herbs", "amazed"],
  laugh: ["laughing", "giggle"],
  love: ["adoring", "enjoy-bowl"],
  grateful: ["grateful", "grateful-hands"],
  cool: ["cool-sunglasses", "finger-guns"],
  // talking
  explaining: ["explaining", "presenting", "presenting-recipe"],
  thinking: ["thinking", "reading-book"],
  listening: ["shh", "steady"],
  tip: ["idea", "tip", "thumbs-up-tip"],
  ok: ["ok-wink", "perfect", "double-thumbs"],
  unsure: ["unsure", "shrug"],
  confused: ["confused", "shrug"],
  // encouragement and success
  cheer: ["you-can-do-it", "strong-arm", "finger-guns"],
  proud: ["medal-proud", "double-thumbs", "chefs-kiss"],
  celebrate: ["party", "cheering", "yay"],
  // trouble
  worried: ["boiling-over", "oops-spill", "unsure"],
  oops: ["facepalm", "oops-spill"],
  alarm: ["caution-hot", "boiling-over", "surprised"],
  hot: ["caution-hot"],
  spicy: ["too-spicy-fan", "spicy-tongue"],
  // time
  waiting: ["waiting-hourglass", "cozy-tea"],
  time: ["stopwatch", "time-check"],
  sleepy: ["dozing", "asleep-chef-hat"],
  // planning
  reading: ["reading-book", "presenting-recipe"],
  checklist: ["checklist", "planning"],
  stepOne: ["step-one"],
  // cooking techniques
  chopping: ["chopping"],
  stirring: ["stirring", "spatula-ready"],
  tossing: ["tossing-pan"],
  whisking: ["whisking"],
  kneading: ["strong-arm"],
  simmering: ["smelling-steam", "simmering-calm", "lifting-lid"],
  lid: ["lifting-lid"],
  sprinkle: ["sprinkling", "smelling-herbs"],
  tasting: ["tasting-yum", "tasting-wink", "tasting-hmm"],
  tastingHmm: ["tasting-hmm"],
  delicious: ["chefs-kiss", "perfect", "tasting-yum"],
  pinch: ["pinch", "a-little", "pinch-wink"],
  balance: ["balancing-flavours"],
  serving: ["serving-bowl", "serving-steam", "enjoy-bowl"],
  cozy: ["cozy-tea"],
  ready: ["spatula-ready"],
  // older names still used around the app
  concerned: ["unsure", "boiling-over"],
  playful: ["giggle", "finger-guns", "ok-wink"],
} as const satisfies Record<string, readonly string[]>;

export type NexMood = keyof typeof POSES;
export const NEX_MOODS = Object.keys(POSES) as NexMood[];

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** The pose file for a mood. `seed` picks a variant, so nex looks different from step to step but never flickers. */
export function nexPose(mood: NexMood, seed: string | number = 0): string {
  const list = POSES[mood] ?? POSES.idle;
  return list[hash(`${mood}:${seed}`) % list.length];
}

export const nexSrc = (mood: NexMood, seed?: string | number) => `/nex/${nexPose(mood, seed)}.webp`;

const CUE_MOOD: Partial<Record<VisualCueId, NexMood>> = {
  chop: "chopping",
  stir: "stirring",
  toss: "tossing",
  golden_onions: "tossing",
  fry_golden: "tossing",
  oil_separates: "lid",
  mushy: "tasting",
  pressure_whistle: "time",
  simmer: "simmering",
  boil: "simmering",
  tadka_splutter: "hot",
  knead: "kneading",
  rest: "waiting",
};

const TEXT_MOOD: Array<[RegExp, NexMood]> = [
  [/\b(serve|plate|enjoy)\b/i, "serving"],
  [/\b(taste|adjust (the )?salt|check (the )?seasoning)\b/i, "tasting"],
  [/\b(garnish|sprinkle|top with|coriander on top)\b/i, "sprinkle"],
  [/\b(chop|cut|slice|dice|grate|mince|peel)\b/i, "chopping"],
  [/\b(whisk|beat|whip)\b/i, "whisking"],
  [/\b(knead|dough)\b/i, "kneading"],
  [/\b(soak|rest|marinate|leave it|set aside|cool)\b/i, "waiting"],
  [/\b(whistle|pressure cook)\b/i, "time"],
  [/\b(fry|saut[eé]|bhun|roast|toss)\b/i, "tossing"],
  [/\b(boil|simmer|cover and cook|cook covered)\b/i, "simmering"],
  [/\b(stir|mix|add)\b/i, "stirring"],
];

/** nex's pose for a cooking step: by its technique, then its words, with the first and last steps special. */
export function moodForStep(step: Pick<Step, "idx" | "text" | "visualCueId" | "flame">, total: number): NexMood {
  if (step.idx === total - 1 && /\b(serve|garnish|top with|enjoy)\b/i.test(step.text)) return "serving";
  if (step.flame === "high") return "hot";
  const byCue = step.visualCueId ? CUE_MOOD[step.visualCueId] : undefined;
  if (byCue) return byCue;
  for (const [re, mood] of TEXT_MOOD) if (re.test(step.text)) return mood;
  return step.idx === 0 ? "stepOne" : "explaining";
}

/** Greeting pose by time of day. */
export function moodForHour(hour: number): NexMood {
  if (hour < 11) return "hello";
  if (hour < 15) return "happy";
  if (hour < 18) return "cozy";
  if (hour < 22) return "ready";
  return "sleepy";
}

/** Pose for each import progress stage, and for each kind of error. */
export const STAGE_MOOD: Record<string, NexMood> = {
  cache: "reading",
  metadata: "reading",
  fetch: "thinking",
  transcript: "reading",
  structure: "checklist",
  gate: "thinking",
  captions: "reading",
  video: "thinking",
  read: "reading",
  extract: "checklist",
  enrich: "tip",
  translate: "explaining",
};

export const ERROR_MOOD: Record<string, NexMood> = {
  not_cooking: "unsure",
  instagram_soon: "happy",
  no_attribution: "explaining",
  quota: "sleepy",
  rate_limited: "waiting",
  ai_down: "sleepy",
  unavailable: "confused",
  no_content: "confused",
  blocked: "grateful",
  unsafe: "oops",
  bad_url: "confused",
  internal: "oops",
};

/** Help! problems → the face that matches the moment (then "you can do it" once fixes are shown). */
export const RESCUE_MOOD: Record<string, NexMood> = {
  too_salty: "worried",
  burnt: "alarm",
  too_watery: "worried",
  too_thick: "thinking",
  too_spicy: "spicy",
  too_sour: "tastingHmm",
  bland: "tastingHmm",
  curdled: "oops",
  undercooked: "waiting",
  sticky: "alarm",
};

/** Mood for a chat reply when the AI didn't give one: read it from the words. */
export function moodFromText(text: string): NexMood {
  const t = text.toLowerCase();
  if (/(turn off|careful|danger|fire|smoke|burn)/.test(t)) return "alarm";
  if (/(spicy|chilli|chili|hot)/.test(t)) return "spicy";
  if (/(instead|swap|use .* (instead|in place))/.test(t)) return "tip";
  if (/(pinch|a little|teaspoon|tsp)/.test(t)) return "pinch";
  if (/(taste|salt)/.test(t)) return "tasting";
  if (/(minute|timer|wait)/.test(t)) return "time";
  if (/(flame|heat)/.test(t)) return "tip";
  if (/(great|perfect|well done|lovely)/.test(t)) return "proud";
  if (/(not sure|don't know|wasn't said|didn't say)/.test(t)) return "unsure";
  return "explaining";
}

/** Moods the chat AI may choose from (kept small so it picks well). */
export const CHAT_MOODS: NexMood[] = ["happy", "explaining", "tip", "ok", "thinking", "unsure", "worried", "alarm", "hot", "spicy", "tasting", "delicious", "pinch", "time", "cheer", "proud", "laugh", "grateful"];
