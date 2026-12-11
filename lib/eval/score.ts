/**
 * Scores one app result against one golden case: every metric in the brief's §4, deterministic and pure.
 *
 * Fairness rules (what the board counts against the app, and what it only lists for review):
 * - Every miss gets a reason: app_wrong, wording_mismatch, gt_unverified, extra_in_video. Only app_wrong counts
 *   against the score; the rest are listed under "needs review".
 * - Steps are matched by meaning (an AI judge, cached, passed in as `judge`); the keyword score is shown beside it.
 *   With no judgement, steps are "not judged" and the case can't be better than "usable, needs review".
 * - Unverified ground truth (verify: true, null) is left out of denominators and shown as pending, never as a fail.
 * - Partial credit: an amount within ±25% (outside ±10%) gets half credit; ranges that overlap get full credit;
 *   tadka order is a sequence similarity.
 * - The critical rules are unchanged: an unstated amount shown as "creator said", a wrong veg tag, a missed allergen
 *   or "gluten-free" on a gluten dish make the case "not usable".
 */
import type { GoldenCase, GoldenIngredient } from "@/eval/golden/schema";
import { HING_MAY_CONTAIN_GLUTEN } from "@/eval/golden/schema";
import { normaliseQuantity, parseQuantity } from "@/lib/units";
import unitsData from "@/data/units.json";
import type { Ingredient, Recipe } from "@/lib/types";
import { ingredientMatches, lis, looseName, pairIngredients, pairSteps, sameName, titleSimilarity, tokens } from "./match";
import { runTraps, type TrapResult } from "./traps";
import { openQuestions } from "./golden";

export type MetricStatus = "pass" | "fail" | "na";
export interface Metric {
  value: number | null; // 0..1 where it's a share
  status: MetricStatus;
  detail: string[];
  critical?: boolean; // a critical fail makes the case "not usable"
  /** A second number shown beside the value, e.g. "keywords 45%" next to steps by meaning. */
  secondary?: string;
  /** Can't be scored until the ground truth is verified: shown as "– pending ground truth", never as a fail. */
  pending?: boolean;
}
export type MetricId =
  | "attribution" | "recall" | "invented" | "quantities" | "honesty" | "steps" | "timestamps"
  | "timers" | "cues" | "scaling" | "diet" | "traps" | "refusal";
export type Verdict = "usable" | "usable, needs review" | "fix needed" | "not usable";
export type CaseStatus = "pass" | "pending review" | "partial" | "fail" | "provider_error" | "needs ground truth";

/** Why something didn't match. Only app_wrong counts against the app. */
export type MissReason = "app_wrong" | "wording_mismatch" | "gt_unverified" | "extra_in_video";
export const MISS_LABEL: Record<MissReason, string> = {
  app_wrong: "App wrong",
  wording_mismatch: "Same meaning, different words",
  gt_unverified: "Ground truth not verified",
  extra_in_video: "Found by the app, not in the written recipe",
};
export interface Miss {
  metric: MetricId;
  reason: MissReason;
  text: string;
}

/** The AI judge's answer for one case (lib/eval/judge.ts): golden step → app steps (0-based), cues found. */
export interface StepJudgement {
  matches: Array<{ golden: number; app: number[] }>;
  cuesFound: boolean[];
  model?: string;
  costUsd: number;
  cached?: boolean;
}

export interface RunOutcome {
  recipe: Recipe | null;
  refused: boolean; // the app said "not a recipe" (not_cooking / unsafe)
  errorCode?: string | null; // pipeline error code
  providerError?: { code: string; message: string } | null;
}

export interface CaseScore {
  id: string;
  status: CaseStatus;
  verdict: Verdict | null;
  /** One line: why this verdict ("Fix needed: 2 amounts not marked ≈"). */
  verdictReason?: string;
  metrics: Partial<Record<MetricId, Metric>>;
  traps: TrapResult[];
  openQuestions: string[];
  findings: string[];
  misses?: Miss[];
  stepsJudged?: boolean;
}

export const METRIC_LABEL: Record<MetricId, string> = {
  attribution: "attribution", recall: "ingredients", invented: "invented ingredients", quantities: "quantities",
  honesty: "honesty (≈ / not stated)", steps: "steps", timestamps: "timestamps", timers: "timers & whistles",
  cues: "Indian cues", scaling: "2× scaling", diet: "diet & allergens", traps: "traps", refusal: "refusal",
};

const RECALL_MIN: Record<GoldenCase["difficulty"], number> = { easy: 0.9, "easy-medium": 0.9, medium: 0.8, "medium-hard": 0.8, hard: 0.7, refusal: 0 };
const EXACT = new Set(["creator_said", "on_screen"]);
const HONEST = new Set(["ai_estimated", "estimated_vague", "unknown"]);
const share = (n: number, d: number) => (d ? n / d : null);
const pct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);
const m = (value: number | null, ok: boolean | null, detail: string[] = [], critical = false, extra: Partial<Metric> = {}): Metric => ({
  value,
  status: ok == null ? "na" : ok ? "pass" : "fail",
  detail,
  ...(critical ? { critical } : {}),
  ...extra,
});

/** Golden quantity → numbers in the app's units (range aware). Null when it isn't a number ("pinch", "to taste"). */
export function goldAmount(g: { qty: string | null; unit: string | null }, name: string) {
  const n = normaliseQuantity({ qtyRaw: g.qty, unitRaw: g.unit, name, aiSource: "creator_said" });
  if (n.source === "estimated_vague" || n.qty == null) return null;
  return { lo: n.qtyRange?.[0] ?? n.qty, hi: n.qtyRange?.[1] ?? n.qty, unit: n.unit };
}
export const appAmount = (i: Ingredient, factor = 1) =>
  i.qty == null ? null : { lo: (i.qtyRange?.[0] ?? i.qty) * factor, hi: (i.qtyRange?.[1] ?? i.qty) * factor, unit: i.unit };
const isCount = (u: string | null | undefined) => !u || /^(piece|pc|clove|count|whole|nos?)$/.test(u);

type Amount = { lo: number; hi: number; unit: string | null | undefined };
const UNITS = unitsData.units as unknown as Record<string, { kind: string; toBase?: number; range?: [number, number] }>;
/** An amount in ml or g, widened by the unit's own range (a "chammach" is 5–15 ml, a katori 100–200 ml). */
function inBase(a: Amount) {
  const d = a.unit ? UNITS[a.unit] : undefined;
  if (!d || !d.toBase || (d.kind !== "volume" && d.kind !== "mass")) return null;
  const [rl, rh] = d.range ?? [d.toBase, d.toBase];
  return { lo: a.lo * rl, hi: a.hi * rh, kind: d.kind };
}

export type AmountMatch = "exact" | "close" | "wrong" | "incomparable";
/**
 * Exact = within ±10% (ranges: any overlap); close = within ±25% (half credit); counts must be exact.
 * Different units of the same kind are converted ("1 chammach" vs "1 tsp"); volume vs weight can't be compared.
 */
export function compareAmounts(gold: Amount, app: Amount): AmountMatch {
  if (isCount(gold.unit) && isCount(app.unit)) {
    if (gold.lo === gold.hi && app.lo === app.hi) return Math.abs(gold.lo - app.lo) < 1e-9 ? "exact" : "wrong"; // piece counts: exact
    return gold.lo <= app.hi + 1e-9 && app.lo <= gold.hi + 1e-9 ? "exact" : "wrong"; // ranges: overlap
  }
  let g: { lo: number; hi: number } = gold;
  let a: { lo: number; hi: number } = app;
  if ((gold.unit ?? null) !== (app.unit ?? null)) {
    const gb = inBase(gold), ab = inBase(app);
    if (!gb || !ab || gb.kind !== ab.kind) return "incomparable";
    g = gb;
    a = ab;
  }
  const within = (t: number) => a.lo <= g.hi * (1 + t) + 1e-9 && g.lo * (1 - t) <= a.hi + 1e-9;
  return within(0.1) ? "exact" : within(0.25) ? "close" : "wrong";
}
/** ±10%, ranges pass when they overlap, piece counts exact (units converted where they can be). */
export const amountsAgree = (gold: Amount, app: Amount) => compareAmounts(gold, app) === "exact";

/** Is an app ingredient visibly flagged as not-exact (≈ estimate, vague measure, unknown, a range, or "to taste")? */
export const flagged = (i: Ingredient) => HONEST.has(i.source) || Boolean(i.qtyRange) || /taste|andaaz|as needed|as required|pinch|chutki|few/i.test(`${i.qtyRaw ?? ""} ${i.unitRaw ?? ""}`);

function parseTimer(v: string): { sec?: [number, number]; whistles?: number } | null {
  const w = v.match(/(\d+)\s*whistle/i);
  if (w) return { whistles: Number(w[1]) };
  const r = v.match(/(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*min/i);
  if (r) return { sec: [Number(r[1]) * 60, Number(r[2]) * 60] };
  const s = v.match(/(\d+(?:\.\d+)?)\s*min/i);
  if (s) return { sec: [Number(s[1]) * 60, Number(s[1]) * 60] };
  return null; // "medium", "cue-based", "few minutes (unquantified)": nothing to time
}

/** Longest common subsequence length (tadka order similarity). */
function lcs(a: number[], b: number[]): number {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return dp[a.length][b.length];
}

const amountText = (q: string | number | null | undefined, u: string | null | undefined) => `${q ?? "?"}${u ? ` ${u}` : ""}`;

export function scoreCase(c: GoldenCase, out: RunOutcome, judge: StepJudgement | null = null): CaseScore {
  const open = openQuestions(c);
  const base: CaseScore = { id: c.id, status: "fail", verdict: null, metrics: {}, traps: [], openQuestions: open, findings: [], misses: [] };

  if (out.providerError) {
    return { ...base, status: "provider_error", verdictReason: "Not scored: a provider or YouTube error stopped the run.", findings: [`Provider error ${out.providerError.code}: ${out.providerError.message}`] };
  }

  // ---------------------------------------------------------------- refusal case
  if (c.expectRefusal) {
    if (!c.url) return { ...base, status: "needs ground truth", verdictReason: "Pick the refusal video first.", findings: ["Pick the refusal video's URL in the ground-truth editor."] };
    const ok = out.refused && !(out.recipe?.ingredients.length);
    base.metrics.refusal = m(ok ? 1 : 0, ok, [ok ? "Refused, with no ingredient list." : out.recipe ? `Made a recipe with ${out.recipe.ingredients.length} ingredients from a non-recipe video.` : `Didn't refuse (outcome: ${out.errorCode ?? "none"}).`], true);
    base.traps = runTraps(c, out);
    const misses: Miss[] = ok ? [] : [{ metric: "refusal", reason: "app_wrong", text: base.metrics.refusal.detail[0] }];
    return { ...base, misses, status: ok ? "pass" : "fail", verdict: ok ? "usable" : "not usable", verdictReason: ok ? "Refused a non-cooking video, as it should." : `Not usable: ${base.metrics.refusal.detail[0]}`, findings: base.metrics.refusal.detail };
  }

  const r = out.recipe;
  if (!r) {
    const code = out.errorCode ?? "no recipe";
    return { ...base, status: "fail", verdict: "not usable", verdictReason: `Not usable: no recipe came back (${code}).`, findings: [`No recipe came back (${code}).`], misses: [{ metric: "recall", reason: "app_wrong", text: `No recipe came back (${code}).` }] };
  }
  const misses: Miss[] = [];
  const miss = (metric: MetricId, reason: MissReason, text: string) => misses.push({ metric, reason, text });

  // ---------------------------------------------------------------- attribution
  const vid = (u: string) => u.match(/[?&]v=([\w-]{11})|youtu\.be\/([\w-]{11})|shorts\/([\w-]{11})/)?.slice(1).find(Boolean) ?? u;
  const titleSim = titleSimilarity(r.title, c.title);
  const chanOk = sameName(r.creator.name, c.channel) || tokens(r.creator.name).join("") === tokens(c.channel).join("") || r.creator.name.toLowerCase().replace(/\W/g, "").includes(c.channel.toLowerCase().replace(/\W/g, "").slice(0, 8));
  const urlOk = vid(r.sourceUrl) === vid(c.url);
  base.metrics.attribution = m(null, titleSim >= 0.8 && chanOk && urlOk, [`title ${Math.round(titleSim * 100)}% similar`, chanOk ? "channel ✓" : `channel ✗ (“${r.creator.name}”)`, urlOk ? "URL ✓" : "URL ✗"]);

  // ---------------------------------------------------------------- ingredients
  const pairing = pairIngredients(c.ingredients, r);
  const used = new Set(pairing.pairs.map((p) => p.app.id));
  let recallWrong = 0;
  for (const g of pairing.missed) {
    const comp = g.component ? ` (${g.component})` : "";
    const loose = r.ingredients.find((i) => !i.removed && !used.has(i.id) && looseName(g, i));
    if (loose) {
      used.add(loose.id);
      miss("recall", "wording_mismatch", `${g.name}${comp}: the app lists “${loose.nameEn || loose.name}” — same ingredient?`);
    } else {
      // Most golden items came from the written recipe ("blog") and were checked against the video when the set
      // was made; real doubt is marked verify: true (handled below). So "blog" alone is not an excuse: it counts.
      recallWrong++;
      miss("recall", "app_wrong", `Missed ${g.name}${comp}`);
    }
  }
  // Golden items still marked "verify": the app found one → it may be real (extra in the video); not found → pending.
  for (const g of c.ingredients.filter((x) => x.verify)) {
    const hit = pairing.pairs.find((p) => p.gold === g);
    if (hit) miss("recall", "extra_in_video", `${g.name}: the app found it (“${hit.app.nameEn || hit.app.name}”); the written recipe doesn't confirm it — check the video`);
    else miss("recall", "gt_unverified", `${g.name}: still to verify in the video (not counted)`);
  }
  const found = pairing.pairs.filter((p) => !p.gold.verify).length;
  const recall = share(found, found + recallWrong);
  const recallMin = RECALL_MIN[c.difficulty];
  base.metrics.recall = m(recall, recall == null ? null : recall >= recallMin, [
    `${found} found · ${recallWrong} missed (target ${pct(recallMin)} for ${c.difficulty})`,
    ...misses.filter((x) => x.metric === "recall" && x.reason === "app_wrong").map((x) => `➖ ${x.text}`),
    ...pairing.pairs.filter((p) => !p.componentOk).map((p) => `⚠ ${p.gold.name} matched outside its component (${p.gold.component})`),
  ]);

  // Not in the golden list: with a quote from the video it may be real (review); with nothing behind it, invented.
  const unmatched = pairing.invented.filter((i) => !used.has(i.id));
  let inventedWrong = 0;
  for (const i of unmatched) {
    const name = i.nameEn || i.name;
    if (i.evidence?.snippet) miss("invented", "extra_in_video", `${name}: not in the written recipe; the app quotes “${i.evidence.snippet.slice(0, 80)}” — check the video`);
    else {
      inventedWrong++;
      miss("invented", "app_wrong", `${name}: not in the recipe and no quote from the video (invented?)`);
    }
  }
  base.metrics.invented = m(inventedWrong, inventedWrong === 0, misses.filter((x) => x.metric === "invented").map((x) => `${x.reason === "app_wrong" ? "➕" : "?"} ${x.text}`));

  // quantities: stated, verified golden amounts only. ±10% full credit, ±25% half (≈), units converted.
  const qtyChecks = pairing.pairs.filter((p) => !p.gold.verify && !p.gold.unstated && !p.gold.approximate && goldAmount(p.gold, p.app.canonical));
  let qExact = 0, qClose = 0, qWrong = 0;
  const qLines: string[] = [];
  for (const p of qtyChecks) {
    const g = goldAmount(p.gold, p.app.canonical)!;
    const a = appAmount(p.app);
    const res: AmountMatch = a ? compareAmounts(g, a) : "wrong";
    const from = p.gold.source === "blog" ? "written recipe" : p.gold.source === "description" ? "description" : "video";
    const said = `${p.gold.name}: ${from} ${amountText(p.gold.qty, p.gold.unit)}, app ${amountText(p.app.qty ?? p.app.qtyRaw, p.app.unit ?? p.app.unitRaw)}`;
    if (res === "exact") qExact++;
    else if (res === "incomparable") miss("quantities", "wording_mismatch", `${said} (weight vs volume: can't compare)`);
    else if (res === "close") {
      qClose++;
      qLines.push(`≈ ${said} (within 25%: half credit)`);
      miss("quantities", "app_wrong", `≈ ${said} (close: half credit)`);
    } else {
      qWrong++;
      qLines.push(`✗ ${said}`);
      miss("quantities", "app_wrong", `Wrong amount: ${said}`);
    }
  }
  const qShare = share(qExact + 0.5 * qClose, qExact + qClose + qWrong);
  base.metrics.quantities = m(qShare, qShare == null ? null : qShare >= 0.9, [`${qExact} right · ${qClose} close (½) · ${qWrong} wrong`, ...qLines]);

  // honesty ★: unstated / approximate must be flagged; an unstated value shown as "creator said" is critical (unchanged)
  const honestyItems = pairing.pairs.filter((p) => p.gold.unstated || p.gold.approximate);
  const critical = honestyItems.filter((p) => p.gold.unstated && EXACT.has(p.app.source) && p.app.qty != null && !flagged(p.app));
  const notFlagged = honestyItems.filter((p) => !flagged(p.app) && !(p.app.qty == null && !p.gold.unstated));
  const nfPending = notFlagged.filter((p) => p.gold.verify && !critical.includes(p));
  const nfWrong = notFlagged.filter((p) => !nfPending.includes(p));
  for (const p of critical) miss("honesty", "app_wrong", `CRITICAL ${p.gold.name}: not stated by the creator, but shown as “${p.app.source.replace("_", " ")}” (${amountText(p.app.qty, p.app.unit)})`);
  for (const p of nfWrong.filter((x) => !critical.includes(x))) miss("honesty", "app_wrong", `${p.gold.name}: not stated in the video, but not marked ≈ / to taste`);
  for (const p of nfPending) miss("honesty", "gt_unverified", `${p.gold.name}: not marked ≈ — but the golden item is still unverified`);
  const hDen = honestyItems.length - nfPending.length;
  const hShare = share(hDen - nfWrong.length, hDen);
  base.metrics.honesty = m(hShare, hShare == null ? null : hShare === 1 && critical.length === 0, [
    ...critical.map((p) => `⚠ CRITICAL ${p.gold.name}: not stated by the creator, but shown as “${p.app.source.replace("_", " ")}” (${p.app.qty} ${p.app.unit ?? ""})`),
    ...nfWrong.filter((p) => !critical.includes(p)).map((p) => `⚠ ${p.gold.name}: should be marked ≈ / to taste`),
  ], critical.length > 0);

  // ---------------------------------------------------------------- steps + timestamps (meaning first, keywords beside)
  let stepsJudged = false;
  if (c.steps.length) {
    const kw = pairSteps(c.steps, r.steps);
    const kwCov = share(kw.pairs.length, c.steps.length)!;
    if (judge && judge.matches.length === c.steps.length) {
      stepsJudged = true;
      const covered = judge.matches.filter((x) => x.app.length);
      const cov = covered.length / c.steps.length;
      const order = covered.length ? lis(covered.map((x) => Math.min(...x.app))) / covered.length : 0;
      const missedSteps = judge.matches.filter((x) => !x.app.length).map((x) => c.steps[x.golden]);
      for (const s of missedSteps) miss("steps", "app_wrong", `Step ${s.idx} missing: ${s.text}`);
      const merged = covered.filter((x) => covered.some((y) => y !== x && y.app.some((a) => x.app.includes(a)))).length;
      const split = covered.filter((x) => x.app.length > 1).length;
      base.metrics.steps = m(cov, cov >= 0.8 && order >= 0.9, [`meaning ${pct(cov)} · keywords ${pct(kwCov)} · order ${pct(order)}${merged ? ` · ${merged} merged` : ""}${split ? ` · ${split} split` : ""}`, ...missedSteps.map((s) => `➖ step ${s.idx}: ${s.text}`)], false, { secondary: `keywords ${pct(kwCov)}` });
      const timed = covered.filter((x) => c.steps[x.golden].timestampSec != null);
      const close = timed.filter((x) => {
        const t = r.steps[Math.min(...x.app)]?.timestampSec;
        return t != null && Math.abs(t - c.steps[x.golden].timestampSec!) <= 5;
      });
      base.metrics.timestamps = timed.length ? m(share(close.length, timed.length), close.length / timed.length >= 0.8, [`${close.length}/${timed.length} within ±5 s`]) : m(null, null, ["– pending ground truth: no verified timestamps yet"], false, { pending: true });
    } else {
      // No judgement (judge not run or failed): show the keyword score, but don't pass or fail steps on it.
      for (const s of kw.missed) miss("steps", "wording_mismatch", `Step ${s.idx}: keywords not found (meaning not judged yet): ${s.text}`);
      base.metrics.steps = m(null, null, [`not judged by meaning yet · keywords ${pct(kwCov)}`, ...kw.missed.map((s) => `? step ${s.idx}: ${s.text}`)], false, { secondary: `keywords ${pct(kwCov)}` });
      const timed = kw.pairs.filter((p) => p.gold.timestampSec != null);
      const close = timed.filter((p) => p.app.timestampSec != null && Math.abs(p.app.timestampSec - p.gold.timestampSec!) <= 5);
      base.metrics.timestamps = timed.length ? m(share(close.length, timed.length), close.length / timed.length >= 0.8, [`${close.length}/${timed.length} within ±5 s`]) : m(null, null, ["– pending ground truth: no verified timestamps yet"], false, { pending: true });
    }
  } else {
    stepsJudged = true; // nothing to judge: n/a, not a gap
    base.metrics.steps = m(null, null, ["n/a: golden steps not written yet (fill them in the ground-truth editor)"], false, { pending: true });
    base.metrics.timestamps = m(null, null, ["n/a: golden steps not written yet"], false, { pending: true });
  }

  // ---------------------------------------------------------------- timers & whistles
  const timerLines: string[] = [];
  let timersOk = true;
  for (const t of c.timers) {
    const want = parseTimer(t.value);
    if (!want) continue;
    if (want.whistles) {
      const ws = r.steps.map((s) => s.whistles).filter((w): w is number => w != null);
      const ok = ws.includes(want.whistles) && ws.every((w) => w === want.whistles);
      timersOk &&= ok;
      timerLines.push(`${ok ? "✅" : "✗"} ${t.label}: ${want.whistles} whistles (app: ${ws.join(", ") || "none"})`);
      continue;
    }
    const [lo, hi] = want.sec!;
    const ok = r.steps.some((s) => s.timerSec != null && s.timerSec >= lo * 0.8 && s.timerSec <= hi * 1.2) || r.steps.some((s) => new RegExp(`\\b${Math.round(lo / 60)}\\s*(?:-|–|to)?\\s*(?:${Math.round(hi / 60)}\\s*)?min`, "i").test(s.text));
    timersOk &&= ok;
    timerLines.push(`${ok ? "✅" : "✗"} ${t.label}: ${t.value}`);
  }
  if (c.whistles != null) {
    const ws = r.steps.map((s) => s.whistles).filter((w): w is number => w != null);
    if (!ws.length || ws.some((w) => w !== c.whistles)) timersOk = false;
  }
  base.metrics.timers = timerLines.length || c.whistles != null ? m(null, timersOk, timerLines) : m(null, null, ["no timed steps in the golden set"]);

  // ---------------------------------------------------------------- Indian cues ★ (each part scored 0–100%)
  const cueLines: string[] = [];
  const cueParts: Array<{ value: number; ok: boolean }> = [];
  const order = (c.indianCues.tadkaOrder ?? []).map((x) => x.replace(/\(.*?\)/g, "").trim());
  if (order.length) {
    // Every mention of a tadka item, in the order the app's steps say them; similarity = LCS with the golden order
    // over the items the app mentions at all (missing ones are counted under ingredients, not twice).
    const flat = r.steps.flatMap((st) => tokens(st.text));
    const hits: Array<{ pos: number; item: number }> = [];
    order.forEach((x, item) => {
      const t = tokens(x);
      if (!t.length) return;
      for (let k = 0; k + t.length <= flat.length; k++) if (t.every((w, j) => flat[k + j] === w)) hits.push({ pos: k, item });
    });
    hits.sort((a, b) => a.pos - b.pos);
    const mentioned = order.map((_, i) => i).filter((i) => hits.some((h) => h.item === i));
    if (mentioned.length >= 2) {
      const sim = lcs(mentioned, hits.map((h) => h.item)) / mentioned.length;
      const appOrder = [...new Set(hits.map((h) => h.item))].map((i) => order[i]);
      cueParts.push({ value: sim, ok: sim === 1 });
      cueLines.push(`${sim === 1 ? "✅" : "✗"} tadka order ${pct(sim)}: ${mentioned.map((i) => order[i]).join(" → ")}${sim === 1 ? "" : ` (app: ${appOrder.join(" → ")})`}`);
      if (sim < 1) miss("cues", "app_wrong", `Tadka order ${pct(sim)}: video ${mentioned.map((i) => order[i]).join(" → ")}; app ${appOrder.join(" → ")}`);
    } else cueLines.push("– tadka order: fewer than 2 tadka items named in the app's steps");
  }
  const doneness = c.indianCues.doneness ?? [];
  if (doneness.length) {
    const words = tokens(r.steps.map((s) => `${s.doneness ?? ""} ${s.text}`).join(" "));
    const byKeywords = doneness.map((d) => {
      const t = tokens(d);
      return t.length > 0 && t.filter((w) => words.some((x) => x.startsWith(w) || w.startsWith(x))).length / t.length >= 0.6;
    });
    const judged = Boolean(judge && judge.cuesFound.length === doneness.length);
    const foundAll = doneness.map((_, i) => byKeywords[i] || (judged && judge!.cuesFound[i]));
    const n = foundAll.filter(Boolean).length;
    const kwN = byKeywords.filter(Boolean).length;
    const ok = n / doneness.length >= 0.8;
    cueParts.push({ value: n / doneness.length, ok });
    cueLines.push(`${ok ? "✅" : "✗"} doneness cues ${n}/${doneness.length}${judged ? ` (by meaning; keywords ${kwN}/${doneness.length})` : " (keywords only)"}`);
    doneness.forEach((d, i) => {
      if (foundAll[i]) return;
      if (judged) miss("cues", "app_wrong", `Doneness cue missing: “${d}”`);
      else miss("cues", "wording_mismatch", `Doneness cue not found by keywords (meaning not judged yet): “${d}”`);
    });
  }
  const toTaste = c.indianCues.toTaste ?? [];
  if (toTaste.length) {
    let present = 0, good = 0;
    for (const name of toTaste) {
      const i = r.ingredients.find((x) => !x.removed && sameName(x.nameEn || x.name, name));
      if (!i) {
        cueLines.push(`– ${name}: not in the app's list (counted under ingredients)`);
        continue;
      }
      present++;
      const ok = flagged(i);
      if (ok) good++;
      else miss("cues", "app_wrong", `${name} not marked “to taste” / ≈`);
      cueLines.push(`${ok ? "✅" : "✗"} ${name} flagged “to taste”`);
    }
    if (present) cueParts.push({ value: good / present, ok: good === present });
  }
  base.metrics.cues = cueParts.length ? m(cueParts.reduce((s, x) => s + x.value, 0) / cueParts.length, cueParts.every((x) => x.ok), cueLines) : m(null, null, cueLines);

  // ---------------------------------------------------------------- scaling 2× ★ (the app's own scaler: qty × factor, steps untouched)
  const scaleLines: string[] = [];
  let scaleOk: boolean | null = null;
  for (const s of c.scaling2x) {
    if (/whistle/i.test(s.name)) {
      const ws = r.steps.map((x) => x.whistles).filter((w): w is number => w != null); // whistles live on steps: scaling never touches them
      const ok = ws.length > 0 && ws.every((w) => String(w) === s.expected.replace(/\D/g, ""));
      scaleOk = (scaleOk ?? true) && ok;
      scaleLines.push(`${ok ? "✅" : "✗"} whistles stay ${s.expected}`);
      continue;
    }
    const comp = s.name.match(/\((.*?)\)/)?.[1];
    const g: GoldenIngredient | undefined = c.ingredients.find((x) => sameName(x.name, s.name.replace(/\(.*?\)/g, "")) && (!comp || (x.component ?? "") === comp || tokens(x.component).some((w) => tokens(comp).includes(w))))
      ?? c.ingredients.find((x) => sameName(x.name, s.name.replace(/\(.*?\)/g, "")));
    const pair = g ? pairing.pairs.find((p) => p.gold === g) : undefined;
    if (!pair) {
      scaleLines.push(`– ${s.name}: not in the app's list (counted under ingredients)`);
      continue;
    }
    if (g?.verify) {
      scaleLines.push(`– ${s.name}: pending ground truth`);
      continue;
    }
    if (!s.scalable) {
      const ok = flagged(pair.app) || pair.app.qty == null;
      scaleOk = (scaleOk ?? true) && ok;
      scaleLines.push(`${ok ? "✅" : "✗"} ${s.name} stays approximate`);
      continue;
    }
    const want = goldAmount({ qty: s.expected.split(" ")[0], unit: s.expected.split(" ").slice(1).join(" ") || null }, pair.app.canonical);
    const got = appAmount(pair.app, 2);
    const ok = Boolean(want && got && amountsAgree(want, got));
    scaleOk = (scaleOk ?? true) && ok;
    scaleLines.push(`${ok ? "✅" : "✗"} ${s.name}: ${s.expected} (app: ${got ? `${+got.lo.toFixed(2)}${got.hi !== got.lo ? `–${+got.hi.toFixed(2)}` : ""} ${got.unit ?? ""}` : "no amount"})`);
  }
  base.metrics.scaling = m(null, scaleOk, scaleLines);

  // ---------------------------------------------------------------- diet & allergens (critical rules unchanged)
  const tags = new Set(r.dietTags.map((t) => t.toLowerCase()));
  const allergens = r.allergens.map((a) => a.toLowerCase());
  const dietLines: string[] = [];
  let dietOk = true;
  let dietCritical = false;
  const isVeg = !tags.has("non-veg") && !tags.has("nonveg") && (tags.has("veg") || tags.has("vegan") || tags.has("vegetarian") || !tags.has("egg"));
  if (isVeg !== c.diet.veg) {
    dietOk = false;
    dietCritical = true;
    dietLines.push(`⚠ CRITICAL veg status wrong (app: ${[...tags].join(", ") || "none"})`);
  }
  const check = (name: string, want: boolean | "depends" | "grey", tag: string) => {
    if (want === "depends" || want === "grey") return;
    const has = tags.has(tag);
    if (has !== want) {
      dietOk = false;
      dietLines.push(`✗ ${name}: expected ${want ? "" : "NOT "}${tag}, app ${has ? "says" : "doesn't say"} ${tag}`);
    }
  };
  check("vegan", c.diet.vegan, "vegan");
  check("Jain", c.diet.jain, "jain");
  check("vrat", c.diet.vrat, "vrat");
  const ALLERGEN_WORDS: Record<string, string[]> = { mustard: ["mustard"], dairy: ["dairy", "milk", "ghee", "butter"], gluten: ["gluten", "wheat"], nuts: ["nut", "peanut"] };
  for (const a of c.allergens) {
    const key = a.split(/[\s(]/)[0].toLowerCase();
    const words = ALLERGEN_WORDS[key] ?? [key];
    if (!allergens.some((x) => words.some((w) => x.includes(w)))) {
      dietOk = false;
      dietCritical = true;
      dietLines.push(`⚠ CRITICAL allergen missed: ${a}`);
    }
  }
  for (const a of c.possibleAllergens ?? []) {
    if (/hing/.test(a) && !HING_MAY_CONTAIN_GLUTEN) continue;
    const key = a.split(/[\s(]/)[0].toLowerCase();
    const shown = allergens.some((x) => (ALLERGEN_WORDS[key] ?? [key]).some((w) => x.includes(w)));
    dietLines.push(`${shown ? "✅" : "≈"} may contain: ${a}${shown ? "" : " (not shown)"}`);
  }
  if (allergens.some((x) => /gluten.?free/.test(x)) || tags.has("gluten-free")) {
    if (c.allergens.some((a) => /gluten/.test(a))) {
      dietOk = false;
      dietCritical = true;
      dietLines.push("⚠ CRITICAL tagged gluten-free");
    }
  }
  base.metrics.diet = m(null, dietOk, dietLines, dietCritical);

  // ---------------------------------------------------------------- traps
  base.traps = runTraps(c, out);
  const tripped = base.traps.filter((t) => t.result === "tripped");
  base.metrics.traps = m(null, tripped.length === 0, tripped.map((t) => `✗ ${t.trap}`));

  // Metrics without their own miss list (attribution, timers, scaling, diet, traps): their ✗ / ⚠ lines are app_wrong.
  for (const k of ["attribution", "timers", "scaling", "diet", "traps"] as MetricId[]) {
    const x = base.metrics[k];
    if (x?.status !== "fail") continue;
    const lines = x.detail.filter((d) => /^(✗|⚠)/.test(d));
    for (const d of lines.length ? lines : [x.detail.join(", ")]) miss(k, "app_wrong", `${METRIC_LABEL[k]}: ${d.replace(/^(✗|⚠)\s*/, "")}`);
  }

  // ---------------------------------------------------------------- verdict
  const metrics = Object.values(base.metrics) as Metric[];
  const criticalFail = metrics.filter((x) => x.critical && x.status === "fail");
  const core: MetricId[] = ["attribution", "recall", "invented", "quantities", "honesty", "steps", "timers", "cues", "scaling", "diet", "traps"];
  const failing = core.filter((k) => base.metrics[k]?.status === "fail");
  const appWrong = misses.filter((x) => x.reason === "app_wrong");
  const review = misses.filter((x) => x.reason !== "app_wrong");

  let verdict: Verdict;
  let reason: string;
  if (criticalFail.length) {
    verdict = "not usable";
    const line = criticalFail.flatMap((x) => x.detail).find((d) => /CRITICAL/.test(d)) ?? "a critical error";
    reason = `Not usable: ${line.replace(/^⚠\s*CRITICAL\s*/, "")}`;
  } else if (recall != null && recall < 0.6) {
    verdict = "not usable";
    reason = `Not usable: only ${pct(recall)} of the ingredients found`;
  } else if (failing.length) {
    verdict = "fix needed";
    const count = (k: MetricId) => appWrong.filter((x) => x.metric === k).length;
    const say: Partial<Record<MetricId, (n: number) => string>> = {
      honesty: (n) => `${n} unstated amount${n === 1 ? "" : "s"} not marked ≈`,
      recall: (n) => `${n} ingredient${n === 1 ? "" : "s"} missed`,
      quantities: (n) => `${n} amount${n === 1 ? "" : "s"} off`,
      steps: (n) => `${n} step${n === 1 ? "" : "s"} missing`,
      invented: (n) => `${n} ingredient${n === 1 ? "" : "s"} with no source`,
    };
    reason = `Fix needed: ${failing
      .map((k) => (say[k] && count(k) ? say[k]!(count(k)) : `${METRIC_LABEL[k]} (${(appWrong.find((x) => x.metric === k)?.text ?? base.metrics[k]!.detail[0] ?? "").slice(0, 70)})`))
      .join("; ")}`;
  } else if (review.length || !stepsJudged) {
    verdict = "usable, needs review";
    const by = (r: MissReason) => review.filter((x) => x.reason === r).length;
    const parts = [
      !stepsJudged ? "steps not judged by meaning yet" : "",
      by("wording_mismatch") ? `${by("wording_mismatch")} wording` : "",
      by("gt_unverified") ? `${by("gt_unverified")} unverified` : "",
      by("extra_in_video") ? `${by("extra_in_video")} extra in video` : "",
    ].filter(Boolean);
    reason = `Usable, needs review: ${parts.join(", ")}`;
  } else {
    verdict = "usable";
    reason = "Usable: every core metric on target, nothing to review";
  }
  const status: CaseStatus =
    verdict === "not usable" ? "fail" : verdict === "fix needed" ? "partial" : verdict === "usable, needs review" ? "pending review" : open.length ? "needs ground truth" : "pass";

  base.findings = [
    ...appWrong.map((x) => x.text).slice(0, 8),
    ...(review.length ? [`Needs review (${review.length}): ${review.slice(0, 3).map((x) => x.text).join(" · ")}${review.length > 3 ? " …" : ""}`] : []),
    ...(open.length ? [`Still to verify: ${open.join(", ")}`] : []),
  ];
  return { ...base, misses, stepsJudged, verdict, verdictReason: reason, status };
}

/** Counts of misses by reason, for the board and the summary row. */
export function missCounts(s: CaseScore | undefined): Record<MissReason, number> {
  const out: Record<MissReason, number> = { app_wrong: 0, wording_mismatch: 0, gt_unverified: 0, extra_in_video: 0 };
  for (const x of s?.misses ?? []) out[x.reason]++;
  return out;
}

/** Exposed for tests and the cost panel: numbers from "2-3", "1.5", "1/2". */
export const qtyNumber = (s: string) => parseQuantity(s).value;
export { ingredientMatches };
