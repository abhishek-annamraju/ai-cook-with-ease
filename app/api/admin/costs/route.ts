import { getRecipe, listCosts, storageStatus } from "@/lib/server/store";
import { costMix } from "@/lib/costMix";
import { allow } from "@/lib/server/rate-limit";
import { isAdmin } from "@/lib/server/admin";

export const runtime = "nodejs";

/** Cost dashboard data. Passkey in a header (never in the URL, so it doesn't land in logs). */
export async function GET(request: Request) {
  if (!allow(request, "admin", 10)) return Response.json({ error: "Slow down" }, { status: 429 });
  if (!process.env.ADMIN_PASSKEY) {
    return Response.json({ error: "The admin passkey isn't set up on this server. Add ADMIN_PASSKEY to the environment variables (e.g. in Vercel) and redeploy." }, { status: 503 });
  }
  if (!isAdmin(request)) return Response.json({ error: "Wrong passkey" }, { status: 401 });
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
  const parsingPerRecipe = Object.values(byRecipe);
  const sorted = [...parsingPerRecipe].sort((a, b) => a - b);
  // Where the money goes: by activity (parsing, Q&A by voice/typed, Help!, versions, translation), overall and per recipe.
  const mix = costMix(rows);
  const recipeBreakdown = await Promise.all(
    mix.perRecipe.slice(0, 30).map(async (r) => ({ ...r, title: (await getRecipe(r.recipeKey).catch(() => null))?.title ?? null })),
  );
  return Response.json({
    mix: mix.mix,
    perRecipe: recipeBreakdown,
    perQuestion: mix.perQuestion,
    total: rows.reduce((a, r) => a + r.costUsd, 0),
    recipes: parsingPerRecipe.length,
    avgPerRecipe: parsingPerRecipe.length ? parsingPerRecipe.reduce((a, b) => a + b, 0) / parsingPerRecipe.length : 0,
    p90PerRecipe: sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] : 0,
    failures: rows.filter((r) => !r.ok).length,
    ...storageStatus(),
    byScope,
    byModel,
    recent: rows.slice(0, 50),
  });
}
