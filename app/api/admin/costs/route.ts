import { timingSafeEqual } from "node:crypto";
import { listCosts } from "@/lib/server/store";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

function ok(given: string) {
  const want = process.env.ADMIN_PASSKEY ?? "";
  if (!want || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Cost dashboard data. Passkey in a header (never in the URL, so it doesn't land in logs). */
export async function GET(request: Request) {
  if (!allow(request, "admin", 10)) return Response.json({ error: "Slow down" }, { status: 429 });
  if (!ok(request.headers.get("x-admin-passkey") ?? "")) return Response.json({ error: "Wrong passkey" }, { status: 401 });
  const rows = await listCosts(2000);
  const byScope: Record<string, { calls: number; usd: number; tokensIn: number; tokensOut: number }> = {};
  const byRecipe: Record<string, number> = {};
  const byModel: Record<string, { calls: number; usd: number }> = {};
  for (const r of rows) {
    const s = (byScope[r.scope] ??= { calls: 0, usd: 0, tokensIn: 0, tokensOut: 0 });
    s.calls++;
    s.usd += r.costUsd;
    s.tokensIn += r.tokensIn;
    s.tokensOut += r.tokensOut;
    const m = (byModel[`${r.provider}/${r.model}`] ??= { calls: 0, usd: 0 });
    m.calls++;
    m.usd += r.costUsd;
    if (r.scope === "extract" && r.recipeKey) byRecipe[r.recipeKey] = (byRecipe[r.recipeKey] ?? 0) + r.costUsd;
  }
  const perRecipe = Object.values(byRecipe);
  const sorted = [...perRecipe].sort((a, b) => a - b);
  return Response.json({
    total: rows.reduce((a, r) => a + r.costUsd, 0),
    recipes: perRecipe.length,
    avgPerRecipe: perRecipe.length ? perRecipe.reduce((a, b) => a + b, 0) / perRecipe.length : 0,
    p90PerRecipe: sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] : 0,
    failures: rows.filter((r) => !r.ok).length,
    byScope,
    byModel,
    recent: rows.slice(0, 50),
  });
}
