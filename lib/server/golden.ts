import "server-only";
import { ensureTables, getPool, hasDatabase } from "./db";
import { GOLDEN, applyOverride, type GoldenOverride } from "@/lib/eval/golden";
import type { GoldenCase } from "@/eval/golden/schema";

/** Golden overrides from the /test editor: Postgres when DATABASE_URL is set, else memory. */
const mem = new Map<string, GoldenOverride>();

export async function getOverrides(): Promise<Record<string, GoldenOverride>> {
  if (hasDatabase()) {
    try {
      await ensureTables();
      const r = await getPool().query("select case_id, value from gk_golden_overrides");
      return Object.fromEntries(r.rows.map((x) => [x.case_id, x.value as GoldenOverride]));
    } catch (e) {
      console.error(`golden: database error (${e instanceof Error ? e.message.slice(0, 120) : "unknown"})`);
    }
  }
  return Object.fromEntries(mem);
}

export async function saveOverride(caseId: string, value: GoldenOverride): Promise<void> {
  mem.set(caseId, value);
  if (!hasDatabase()) return;
  await ensureTables();
  await getPool().query(
    `insert into gk_golden_overrides (case_id, value, updated_at) values ($1, $2, now())
     on conflict (case_id) do update set value = excluded.value, updated_at = now()`,
    [caseId, JSON.stringify(value)],
  );
}

/** The golden set as scored: files + overrides. */
export async function loadGolden(): Promise<GoldenCase[]> {
  const o = await getOverrides();
  return GOLDEN.map((c) => applyOverride(c, o[c.id]));
}
