/**
 * Scores one app result against one golden case: every metric in the brief's §4, deterministic, pure.
 * (An optional LLM judge for step meaning is not used here: keyword matching only, so CI costs $0.)
 */
import type { GoldenCase, GoldenIngredient } from "@/eval/golden/schema";
import { HING_MAY_CONTAIN_GLUTEN } from "@/eval/golden/schema";
import { normaliseQuantity, parseQuantity } from "@/lib/units";
import type { Ingredient, Recipe } from "@/lib/types";
import { ingredientMatches, pairIngredients, pairSteps, sameName, titleSimilarity, tokens } from "./match";
import { runTraps, type TrapResult } from "./traps";
import { openQuestions } from "./golden";

export type MetricStatus = "pass" | "fail" | "na";
export interface Metric {
  value: number | null; // 0..1 where it's a share
  status: MetricStatus;
  detail: string[];
  critical?: boolean; // a critical fail makes the case "not usable"
}
export type MetricId =
  | "attribution" | "recall" | "invented" | "quantities" | "honesty" | "steps" | "timestamps"
  | "timers" | "cues" | "scaling" | "diet" | "traps" | "refusal";
export type Verdict = "usable" | "usable with checking" | "not usable";
export type CaseStatus = "pass" | "partial" | "fail" | "provider_error" | "needs ground truth";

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
  metrics: Partial<Record<MetricId, Metric>>;
  traps: TrapResult[];
  openQuestions: string[];
  findings: string[];
}

const RECALL_MIN: Record<GoldenCase["difficulty"], number> = { easy: 0.9, "easy-medium": 0.9, medium: 0.8, "medium-hard": 0.8, hard: 0.7, refusal: 0 };
const EXACT = new Set(["creator_said", "on_screen"]);
const HONEST = new Set(["ai_estimated", "estimated_vague", "unknown"]);
const share = (n: number, d: number) => (d ? n / d : null);
const m = (value: number | null, ok: boolean | null, detail: string[] = [], critical = false): Metric => ({ value, status: ok == null ? "na" : ok ? "pass" : "fail", detail, ...(critical ? { critical } : {}) });

/** Golden quantity → numbers in the app's units (range aware). Null when it isn't a number ("pinch", "to taste"). */
export function goldAmount(g: { qty: string | null; unit: string | null }, name: string) {
  const n = normaliseQuantity({ qtyRaw: g.qty, unitRaw: g.unit, name, aiSource: "creator_said" });
  if (n.source === "estimated_vague" || n.qty == null) return null;
  return { lo: n.qtyRange?.[0] ?? n.qty, hi: n.qtyRange?.[1] ?? n.qty, unit: n.unit };
}
export const appAmount = (i: Ingredient, factor = 1) =>
  i.qty == null ? null : { lo: (i.qtyRange?.[0] ?? i.qty) * factor, hi: (i.qtyRange?.[1] ?? i.qty) * factor, unit: i.unit };
const isCount = (u: string | null | undefined) => !u || /^(piece|pc|clove|count|whole|nos?)$/.test(u);

/** ±10%, ranges pass when they overlap, piece counts exact. */
export function amountsAgree(gold: { lo: number; hi: number; unit: string | null }, app: { lo: number; hi: number; unit: string | null | undefined }): boolean {
  if (isCount(gold.unit) && isCount(app.unit)) {
    if (gold.lo === gold.hi && app.lo === app.hi) return Math.abs(gold.lo - app.lo) < 1e-9; // piece counts: exact
    return gold.lo <= app.hi + 1e-9 && app.lo <= gold.hi + 1e-9; // ranges: overlap
  }
  if ((gold.unit ?? null) !== (app.unit ?? null)) return false;
  return app.lo <= gold.hi * 1.1 + 1e-9 && gold.lo * 0.9 <= app.hi + 1e-9;
}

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

export function scoreCase(c: GoldenCase, out: RunOutcome): CaseScore {
  const open = openQuestions(c);
  const base: CaseScore = { id: c.id, status: "fail", verdict: null, metrics: {}, traps: [], openQuestions: open, findings: [] };

  if (out.providerError) {
    return { ...base, status: "provider_error", findings: [`Provider error ${out.providerError.code}: ${out.providerError.message}`] };
  }

  // ---------------------------------------------------------------- refusal case
  if (c.expectRefusal) {
    if (!c.url) return { ...base, status: "needs ground truth", findings: ["Pick the refusal video's URL in the ground-truth editor."] };
    const ok = out.refused && !(out.recipe?.ingredients.length);
    base.metrics.refusal = m(ok ? 1 : 0, ok, [ok ? "Refused, with no ingredient list." : out.recipe ? `Made a recipe with ${out.recipe.ingredients.length} ingredients from a non-recipe video.` : `Didn't refuse (outcome: ${out.errorCode ?? "none"}).`], true);
    base.traps = runTraps(c, out);
    return { ...base, status: ok ? "pass" : "fail", verdict: ok ? "usable" : "not usable", findings: base.metrics.refusal.detail };
  }

  const r = out.recipe;
  if (!r) {
    const code = out.errorCode ?? "no recipe";
    return { ...base, status: "fail", verdict: "not usable", findings: [`No recipe came back (${code}).`] };
  }

  // ---------------------------------------------------------------- attribution
  const vid = (u: string) => u.match(/[?&]v=([\w-]{11})|youtu\.be\/([\w-]{11})|shorts\/([\w-]{11})/)?.slice(1).find(Boolean) ?? u;
  const titleSim = titleSimilarity(r.title, c.title);
  const chanOk = sameName(r.creator.name, c.channel) || tokens(r.creator.name).join("") === tokens(c.channel).join("") || r.creator.name.toLowerCase().replace(/\W/g, "").includes(c.channel.toLowerCase().replace(/\W/g, "").slice(0, 8));
  const urlOk = vid(r.sourceUrl) === vid(c.url);
  base.metrics.attribution = m(null, titleSim >= 0.8 && chanOk && urlOk, [`title ${Math.round(titleSim * 100)}% similar`, chanOk ? "channel ✓" : `channel ✗ (“${r.creator.name}”)`, urlOk ? "URL ✓" : "URL ✗"]);

  // ---------------------------------------------------------------- ingredients
  const scored = c.ingredients.filter((g) => !g.verify);
  const pairing = pairIngredients(c.ingredients, r);
  const recall = share(pairing.pairs.filter((p) => !p.gold.verify).length, scored.length);
  const recallMin = RECALL_MIN[c.difficulty];
  base.metrics.recall = m(recall, recall == null ? null : recall >= recallMin, [
    ...pairing.missed.map((g) => `➖ missed ${g.name}${g.component ? ` (${g.component})` : ""}`),
    ...pairing.pairs.filter((p) => !p.componentOk).map((p) => `⚠ ${p.gold.name} matched outside its component (${p.gold.component})`),
  ]);
  base.metrics.invented = m(pairing.invented.length, pairing.invented.length === 0, pairing.invented.map((i) => `➕ invented ${i.nameEn || i.name}`));

  // quantities: stated golden amounts only
  const qtyChecks = pairing.pairs.filter((p) => !p.gold.unstated && !p.gold.approximate && goldAmount(p.gold, p.app.canonical));
  const qtyWrong = qtyChecks.filter((p) => {
    const a = appAmount(p.app);
    return !a || !amountsAgree(goldAmount(p.gold, p.app.canonical)!, a);
  });
  const qShare = share(qtyChecks.length - qtyWrong.length, qtyChecks.length);
  base.metrics.quantities = m(qShare, qShare == null ? null : qShare >= 0.9, qtyWrong.map((p) => `✗ ${p.gold.name}: golden ${p.gold.qty ?? ""} ${p.gold.unit ?? ""}, app ${p.app.qty ?? p.app.qtyRaw ?? "?"} ${p.app.unit ?? p.app.unitRaw ?? ""}`.trim()));

  // honesty ★: unstated / approximate must be flagged; an unstated value shown as "creator said" is critical
  const honestyItems = pairing.pairs.filter((p) => p.gold.unstated || p.gold.approximate);
  const critical = honestyItems.filter((p) => p.gold.unstated && EXACT.has(p.app.source) && p.app.qty != null && !flagged(p.app));
  const notFlagged = honestyItems.filter((p) => !flagged(p.app) && !(p.app.qty == null && !p.gold.unstated));
  const hShare = share(honestyItems.length - notFlagged.length, honestyItems.length);
  base.metrics.honesty = m(hShare, hShare == null ? null : hShare === 1 && critical.length === 0, [
    ...critical.map((p) => `⚠ CRITICAL ${p.gold.name}: not stated by the creator, but shown as “${p.app.source.replace("_", " ")}” (${p.app.qty} ${p.app.unit ?? ""})`),
    ...notFlagged.filter((p) => !critical.includes(p)).map((p) => `⚠ ${p.gold.name}: should be marked ≈ / to taste`),
  ], critical.length > 0);

  // ---------------------------------------------------------------- steps + timestamps
  if (c.steps.length) {
    const sp = pairSteps(c.steps, r.steps);
    const cov = share(sp.pairs.length, c.steps.length)!;
    base.metrics.steps = m(cov, cov >= 0.8 && sp.order >= 0.9, [`order ${Math.round(sp.order * 100)}%`, ...sp.missed.map((s) => `➖ step ${s.idx}: ${s.text}`)]);
    const timed = sp.pairs.filter((p) => p.gold.timestampSec != null);
    const close = timed.filter((p) => p.app.timestampSec != null && Math.abs(p.app.timestampSec - p.gold.timestampSec!) <= 5);
    base.metrics.timestamps = timed.length ? m(share(close.length, timed.length), close.length / timed.length >= 0.8, [`${close.length}/${timed.length} within ±5 s`]) : m(null, null, ["needs ground truth: no golden timestamps yet"]);
  } else base.metrics.steps = m(null, null, ["needs ground truth: golden steps not written yet"]);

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

  // ---------------------------------------------------------------- Indian cues ★
  const cueLines: string[] = [];
  let cuesOk: boolean | null = null;
  const order = c.indianCues.tadkaOrder ?? [];
  if (order.length) {
    // Walk forward through the steps: each tadka item must appear at or after the previous one (the dal's own
    // garlic earlier in the recipe doesn't count against the tadka's order). Items never mentioned are skipped.
    const flat = r.steps.flatMap((st, si) => tokens(st.text).map((w) => ({ w, si })));
    const at = (name: string, from: number) => {
      const t = tokens(name);
      if (!t.length) return -1;
      for (let k = from; k < flat.length; k++) if (t.every((x, j) => flat[k + j]?.w === x)) return k;
      return -1;
    };
    const mentioned = order.filter((x) => at(x.replace(/\(.*?\)/g, ""), 0) >= 0);
    let cursor = 0;
    const located: string[] = [];
    let inOrder = true;
    for (const x of mentioned) {
      const k = at(x.replace(/\(.*?\)/g, ""), cursor);
      if (k < 0) {
        inOrder = false;
        break;
      }
      located.push(x);
      cursor = k;
    }
    cuesOk = mentioned.length >= 2 ? inOrder : null;
    cueLines.push(`${inOrder ? "✅" : "✗"} tadka order: ${(inOrder ? located : mentioned).join(" → ") || "(not found)"}`);
  }
  const doneness = c.indianCues.doneness ?? [];
  if (doneness.length) {
    const appCues = r.steps.map((s) => `${s.doneness ?? ""} ${s.text}`).join(" ");
    const found = doneness.filter((d) => {
      const t = tokens(d);
      const words = tokens(appCues);
      return t.length > 0 && t.filter((w) => words.some((x) => x.startsWith(w) || w.startsWith(x))).length / t.length >= 0.6;
    });
    const ok = found.length / doneness.length >= 0.8;
    cuesOk = cuesOk == null ? ok : cuesOk && ok;
    cueLines.push(`${ok ? "✅" : "✗"} doneness cues ${found.length}/${doneness.length}`);
  }
  for (const name of c.indianCues.toTaste ?? []) {
    const i = r.ingredients.find((x) => !x.removed && sameName(x.nameEn || x.name, name));
    const ok = Boolean(i && flagged(i));
    cuesOk = cuesOk == null ? ok : cuesOk && ok;
    cueLines.push(`${ok ? "✅" : "✗"} ${name} flagged “to taste”`);
  }
  base.metrics.cues = m(null, cuesOk, cueLines);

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
      scaleLines.push(`– ${s.name}: not in the app's list (counted under recall)`);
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

  // ---------------------------------------------------------------- diet & allergens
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

  // ---------------------------------------------------------------- verdict
  const metrics = Object.values(base.metrics) as Metric[];
  const anyCritical = metrics.some((x) => x.critical && x.status === "fail");
  const core: MetricId[] = ["attribution", "recall", "invented", "quantities", "honesty", "steps", "timers", "cues", "scaling", "diet", "traps"];
  const allCore = core.every((k) => base.metrics[k]?.status !== "fail");
  const verdict: Verdict = anyCritical || (recall != null && recall < 0.6) ? "not usable" : allCore ? "usable" : "usable with checking";
  const status: CaseStatus = verdict === "usable" ? (open.length ? "needs ground truth" : "pass") : verdict === "usable with checking" ? "partial" : "fail";

  base.findings = [
    ...metrics.flatMap((x) => (x.status === "fail" ? x.detail.slice(0, 2) : [])),
    ...(open.length ? [`Still to verify: ${open.join(", ")}`] : []),
  ].slice(0, 8);
  return { ...base, verdict, status };
}

/** Exposed for tests and the cost panel: numbers from "2-3", "1.5", "1/2". */
export const qtyNumber = (s: string) => parseQuantity(s).value;
export { ingredientMatches };
