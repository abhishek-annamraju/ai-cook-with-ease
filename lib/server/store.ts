import "server-only";
import { ensureTables, getPool, hasDatabase } from "./db";
import type { Recipe } from "@/lib/types";
import { demoRecipeById, isDemoId } from "@/lib/demo";

/**
 * Global recipe cache + logs. Postgres when DATABASE_URL is set; otherwise an in-memory map per server
 * instance (fine for local dev and demos; documented in docs/RISKS.md).
 */
type Mem = {
  recipes: Map<string, Recipe>;
  hidden: Set<string>;
  costs: CostRow[];
  corrections: Map<string, number>;
  feedback: Array<{ at: string; recipeKey: string | null; kind: string; message: string | null }>;
  takedowns: Array<{ at: string; url: string; contact: string; reason: string | null }>;
};
// Kept on globalThis so dev hot-reloads don't wipe it.
const g = globalThis as unknown as { __gkMem?: Mem };
const mem: Mem = (g.__gkMem ??= {
  recipes: new Map<string, Recipe>(),
  hidden: new Set<string>(),
  costs: [] as CostRow[],
  corrections: new Map<string, number>(),
  feedback: [] as Array<{ at: string; recipeKey: string | null; kind: string; message: string | null }>,
  takedowns: [] as Array<{ at: string; url: string; contact: string; reason: string | null }>,
});

export interface CostRow {
  at?: string;
  scope: string;
  recipeKey: string | null;
  label: string;
  provider: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  ms: number;
  ok: boolean;
  channel?: "voice" | "text" | null; // how the user asked (Q&A cost split)
}

let lastDbError: string | null = null;
/** Where cost rows live, for the admin page: "database" (kept) or "memory" (lost on restart / per server instance). */
export const storageStatus = () => ({ storage: hasDatabase() ? ("database" as const) : ("memory" as const), dbError: lastDbError });

async function db<T>(fn: () => Promise<T>, fallback: () => T | Promise<T>): Promise<T> {
  if (!hasDatabase()) return fallback();
  try {
    await ensureTables();
    return await fn();
  } catch (e) {
    lastDbError = e instanceof Error ? e.message.slice(0, 160) : "unknown error";
    console.error(`store: database error (${lastDbError}); using memory`);
    return fallback();
  }
}

export async function getRecipe(key: string): Promise<Recipe | null> {
  if (isDemoId(key)) return demoRecipeById(key); // built-in samples (tour + demo mode)
  return db(
    async () => {
      const r = await getPool().query("select recipe from gk_recipes where key = $1 and not hidden", [key]);
      return (r.rows[0]?.recipe as Recipe) ?? null;
    },
    () => (mem.hidden.has(key) ? null : (mem.recipes.get(key) ?? null)),
  );
}

export async function putRecipe(recipe: Recipe): Promise<void> {
  if (isDemoId(recipe.id)) return; // the samples never change
  mem.recipes.set(recipe.id, recipe);
  await db(
    async () => {
      await getPool().query(
        `insert into gk_recipes (key, recipe, source_url) values ($1, $2, $3)
         on conflict (key) do update set recipe = excluded.recipe`,
        [recipe.id, JSON.stringify(recipe), recipe.sourceUrl],
      );
    },
    () => undefined,
  );
}

export async function isTakenDown(key: string): Promise<boolean> {
  return db(
    async () => (await getPool().query("select 1 from gk_recipes where key = $1 and hidden", [key])).rowCount! > 0,
    () => mem.hidden.has(key),
  );
}

export async function recordCost(row: CostRow) {
  mem.costs.push({ ...row, at: new Date().toISOString() });
  if (mem.costs.length > 5000) mem.costs.splice(0, 1000);
  await db(
    async () => {
      await getPool().query(
        `insert into gk_costs (scope, recipe_key, label, provider, model, tokens_in, tokens_out, cost_usd, ms, ok, channel)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [row.scope, row.recipeKey, row.label, row.provider, row.model, row.tokensIn, row.tokensOut, row.costUsd, row.ms, row.ok, row.channel ?? null],
      );
    },
    () => undefined,
  );
}

export async function listCosts(limit = 500): Promise<CostRow[]> {
  return db<CostRow[]>(
    async () => {
      const r = await getPool().query(
        `select at, scope, recipe_key, label, provider, model, tokens_in, tokens_out, cost_usd, ms, ok, channel
         from gk_costs order by at desc limit $1`,
        [limit],
      );
      return r.rows.map((x) => ({
        at: new Date(x.at).toISOString(), scope: x.scope, recipeKey: x.recipe_key, label: x.label, provider: x.provider, model: x.model,
        tokensIn: x.tokens_in, tokensOut: x.tokens_out, costUsd: Number(x.cost_usd), ms: x.ms, ok: x.ok, channel: x.channel ?? null,
      }));
    },
    () => [...mem.costs].reverse().slice(0, limit),
  );
}

/** Corrections: stored as votes. When CORRECTION_PROMOTE_VOTES (default 3) users agree, the shared recipe updates. */
export async function addCorrection(recipeKey: string, field: string, value: string): Promise<number> {
  return db(
    async () => {
      const r = await getPool().query(
        `insert into gk_corrections (recipe_key, field, value) values ($1,$2,$3)
         on conflict (recipe_key, field, value) do update set votes = gk_corrections.votes + 1, updated_at = now()
         returning votes`,
        [recipeKey, field, value],
      );
      return r.rows[0].votes as number;
    },
    () => {
      const k = `${recipeKey}|${field}|${value}`;
      const v = (mem.corrections.get(k) ?? 0) + 1;
      mem.corrections.set(k, v);
      return v;
    },
  );
}

export async function addFeedback(recipeKey: string | null, kind: string, message: string | null) {
  mem.feedback.push({ at: new Date().toISOString(), recipeKey, kind, message });
  await db(
    async () => {
      await getPool().query("insert into gk_feedback (recipe_key, kind, message) values ($1,$2,$3)", [recipeKey, kind, message]);
    },
    () => undefined,
  );
}

export async function addTakedown(url: string, contact: string, reason: string | null) {
  mem.takedowns.push({ at: new Date().toISOString(), url, contact, reason });
  await db(
    async () => {
      await getPool().query("insert into gk_takedowns (url, contact, reason) values ($1,$2,$3)", [url, contact, reason]);
    },
    () => undefined,
  );
}

export async function hideRecipe(key: string, sourceUrl = "") {
  mem.hidden.add(key);
  await db(
    async () => {
      // Upsert so a takedown also blocks links nobody has imported yet.
      await getPool().query(
        `insert into gk_recipes (key, recipe, source_url, hidden) values ($1, '{}'::jsonb, $2, true)
         on conflict (key) do update set hidden = true`,
        [key, sourceUrl],
      );
    },
    () => undefined,
  );
}
