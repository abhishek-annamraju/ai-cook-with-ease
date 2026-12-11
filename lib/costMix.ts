/**
 * Where the AI money goes: the cost log grouped into what the user did (parse a recipe, ask nex by voice
 * or by typing, Help!, personal versions, translation), overall and per recipe. Pure, so it's tested.
 * Speech to text costs only when OpenAI hearing is on (and only while someone speaks); reading aloud is free.
 */
export const COST_CATEGORIES = [
  { key: "parsing", label: "Recipe parsing" },
  { key: "qaVoice", label: "Q&A by voice" },
  { key: "qaText", label: "Q&A typed" },
  { key: "help", label: "Help!" },
  { key: "versions", label: "Personal versions" },
  { key: "translation", label: "Translation" },
  { key: "voiceIntent", label: "Voice understanding (AI)" },
  { key: "speech", label: "Speech (hearing + nex's voice)" },
] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number]["key"] | "other";

export interface CostLogRow {
  scope: string;
  recipeKey: string | null;
  costUsd: number;
  channel?: "voice" | "text" | null;
}

export function categoryOf(r: CostLogRow): CostCategory {
  switch (r.scope) {
    case "extract":
      return "parsing";
    case "nex":
    case "dadi": // older logs
      return r.channel === "voice" ? "qaVoice" : "qaText";
    case "rescue":
      return "help";
    case "modify":
      return "versions";
    case "translate":
      return "translation";
    case "intent":
      return "voiceIntent";
    case "stt":
    case "tts":
      return "speech";
    default:
      return "other";
  }
}

type Bucket = Record<CostCategory, { usd: number; calls: number }>;
const emptyBucket = (): Bucket =>
  Object.fromEntries([...COST_CATEGORIES.map((c) => c.key), "other"].map((k) => [k, { usd: 0, calls: 0 }])) as Bucket;

export interface RecipeCost {
  recipeKey: string;
  title?: string | null;
  total: number;
  by: Bucket;
}

export function costMix(rows: CostLogRow[]) {
  const mix = emptyBucket();
  const per = new Map<string, RecipeCost>();
  for (const r of rows) {
    const c = categoryOf(r);
    mix[c].usd += r.costUsd;
    mix[c].calls += 1;
    if (!r.recipeKey) continue;
    let rc = per.get(r.recipeKey);
    if (!rc) per.set(r.recipeKey, (rc = { recipeKey: r.recipeKey, total: 0, by: emptyBucket() }));
    rc.total += r.costUsd;
    rc.by[c].usd += r.costUsd;
    rc.by[c].calls += 1;
  }
  const total = Object.values(mix).reduce((a, b) => a + b.usd, 0);
  const avg = (b: { usd: number; calls: number }) => (b.calls ? b.usd / b.calls : 0);
  return {
    total,
    mix,
    perRecipe: [...per.values()].sort((a, b) => b.total - a.total),
    perQuestion: { voice: avg(mix.qaVoice), text: avg(mix.qaText) },
  };
}
export type CostMix = ReturnType<typeof costMix>;
