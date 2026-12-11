import "server-only";
import { ensureTables, getPool, hasDatabase } from "./db";
import { cleanSettings, type AITaskId } from "@/lib/ai/tasks";

/** Admin-chosen AI models per task. Postgres when DATABASE_URL is set (shared by every server instance), else memory. */
type Settings = Partial<Record<AITaskId, string>>;
let mem: Settings = {};
let cache: { at: number; value: Settings } | null = null;
const TTL = 15_000; // other server instances pick up a change within 15 s

export async function getAISettings(): Promise<Settings> {
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  let value = mem;
  if (hasDatabase()) {
    try {
      await ensureTables();
      const r = await getPool().query("select value from gk_settings where key = 'ai_models'");
      value = cleanSettings(r.rows[0]?.value);
    } catch (e) {
      console.error(`settings: database error (${e instanceof Error ? e.message.slice(0, 120) : "unknown"}); using defaults`);
    }
  }
  cache = { at: Date.now(), value };
  return value;
}

export async function saveAISettings(next: Settings): Promise<Settings> {
  const value = cleanSettings(next);
  mem = value;
  if (hasDatabase()) {
    await ensureTables();
    await getPool().query(
      `insert into gk_settings (key, value, updated_at) values ('ai_models', $1, now())
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [JSON.stringify(value)],
    );
  }
  cache = { at: Date.now(), value };
  return value;
}

/** Which way AI text calls go: the existing direct provider keys (default) or OpenRouter. Same storage as above. */
export type AIRoute = "direct" | "openrouter";
let routeMem: AIRoute = "direct";
let routeCache: { at: number; value: AIRoute } | null = null;

export async function getAIRoute(): Promise<AIRoute> {
  if (routeCache && Date.now() - routeCache.at < TTL) return routeCache.value;
  let value = routeMem;
  if (hasDatabase()) {
    try {
      await ensureTables();
      const r = await getPool().query("select value from gk_settings where key = 'ai_route'");
      value = r.rows[0]?.value?.route === "openrouter" ? "openrouter" : "direct";
    } catch (e) {
      console.error(`settings: database error (${e instanceof Error ? e.message.slice(0, 120) : "unknown"}); using the direct route`);
    }
  }
  routeCache = { at: Date.now(), value };
  return value;
}

export async function saveAIRoute(route: AIRoute): Promise<AIRoute> {
  routeMem = route;
  if (hasDatabase()) {
    await ensureTables();
    await getPool().query(
      `insert into gk_settings (key, value, updated_at) values ('ai_route', $1, now())
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [JSON.stringify({ route })],
    );
  }
  routeCache = { at: Date.now(), value: route };
  return route;
}
