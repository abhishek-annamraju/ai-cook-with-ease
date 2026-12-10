import "server-only";
import { Pool } from "pg";

let pool: Pool | null = null;
let ready: Promise<void> | null = null;

export const hasDatabase = () => Boolean(process.env.DATABASE_URL);

export function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not configured on the server.");
    const local = /localhost|127\.0\.0\.1/.test(connectionString);
    pool = new Pool({ connectionString, max: 3, ssl: local ? undefined : { rejectUnauthorized: false } });
  }
  return pool;
}

/** Tables are created automatically on first use. We store derived recipe JSON + links only — never video. */
export async function ensureTables() {
  ready ??= getPool()
    .query(
      `create table if not exists gk_recipes (
         key text primary key,
         recipe jsonb not null,
         source_url text not null,
         created_at timestamptz not null default now(),
         hidden boolean not null default false
       );
       create table if not exists gk_costs (
         id bigserial primary key,
         at timestamptz not null default now(),
         scope text not null,
         recipe_key text,
         label text not null,
         provider text not null,
         model text not null,
         tokens_in int not null,
         tokens_out int not null,
         cost_usd numeric(12,6) not null,
         ms int not null,
         ok boolean not null
       );
       alter table gk_costs add column if not exists channel text;
       create table if not exists gk_settings (
         key text primary key,
         value jsonb not null,
         updated_at timestamptz not null default now()
       );
       create table if not exists gk_corrections (
         recipe_key text not null,
         field text not null,
         value text not null,
         votes int not null default 1,
         updated_at timestamptz not null default now(),
         primary key (recipe_key, field, value)
       );
       create table if not exists gk_feedback (
         id bigserial primary key,
         at timestamptz not null default now(),
         recipe_key text,
         kind text not null,
         message text
       );
       create table if not exists gk_takedowns (
         id bigserial primary key,
         at timestamptz not null default now(),
         url text not null,
         contact text not null,
         reason text,
         status text not null default 'open'
       );`,
    )
    .then(() => undefined)
    .catch((e) => {
      ready = null;
      throw e;
    });
  return ready;
}
