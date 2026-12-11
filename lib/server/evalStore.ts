import "server-only";
import { ensureTables, getPool, hasDatabase } from "./db";

/** Evaluation results and checklists, as JSON documents in gk_settings (Postgres when set up, else memory). */
const mem = new Map<string, unknown>();

export async function getDoc<T>(key: string, fallback: T): Promise<T> {
  if (hasDatabase()) {
    try {
      await ensureTables();
      const r = await getPool().query("select value from gk_settings where key = $1", [key]);
      if (r.rows[0]) return r.rows[0].value as T;
    } catch (e) {
      console.error(`eval store: database error (${e instanceof Error ? e.message.slice(0, 120) : "unknown"})`);
    }
  }
  return (mem.get(key) as T) ?? fallback;
}

export async function setDoc(key: string, value: unknown): Promise<void> {
  mem.set(key, value);
  if (!hasDatabase()) return;
  await ensureTables();
  await getPool().query(
    `insert into gk_settings (key, value, updated_at) values ($1, $2, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
}

export const EVAL_RESULTS = "eval_results"; // { [caseId]: { first?: CaseRun, cached?: CaseRun } }
export const EVAL_SPEECH = "eval_speech"; // speech layer A/B results
export const EVAL_CHECKLIST = "eval_checklist"; // manual on-device checklist
