import { addCorrection, addFeedback, getRecipe, putRecipe } from "@/lib/server/store";
import { allow } from "@/lib/server/rate-limit";
import { normaliseQuantity } from "@/lib/units";
import { redactPII } from "@/lib/safety";

export const runtime = "nodejs";
const PROMOTE = () => Number(process.env.CORRECTION_PROMOTE_VOTES || 3);

/**
 * "Something's wrong" reports and quantity corrections. A correction is stored as a vote; when
 * CORRECTION_PROMOTE_VOTES cooks agree on the same value, the shared cached recipe is updated.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !allow(request, "feedback", 10)) return Response.json({ error: "Try again later" }, { status: 429 });
  const recipeId = typeof body.recipeId === "string" ? body.recipeId.slice(0, 60) : null;
  const kind = typeof body.kind === "string" ? body.kind.slice(0, 40) : "other";
  const message = typeof body.message === "string" ? redactPII(body.message.slice(0, 1000)) : null;
  const c = body.correction as { ingredientId?: string; qtyRaw?: string; unitRaw?: string } | undefined;
  if (recipeId && c?.ingredientId && (c.qtyRaw || c.unitRaw)) {
    const value = `${(c.qtyRaw ?? "").slice(0, 20)}|${(c.unitRaw ?? "").slice(0, 20)}`.toLowerCase().trim();
    const votes = await addCorrection(recipeId, `ingredient:${c.ingredientId}`, value);
    let promoted = false;
    if (votes >= PROMOTE()) {
      const r = await getRecipe(recipeId);
      const ing = r?.ingredients.find((i) => i.id === c.ingredientId);
      if (r && ing) {
        const n = normaliseQuantity({ qtyRaw: c.qtyRaw ?? null, unitRaw: c.unitRaw ?? ing.unitRaw ?? null, name: ing.canonical, aiSource: "creator_said" });
        Object.assign(ing, { qtyRaw: c.qtyRaw ?? ing.qtyRaw, unitRaw: c.unitRaw ?? ing.unitRaw, qty: n.qty, unit: n.unit, qtyRange: n.qtyRange, grams: n.grams, confidence: 0.9, note: `Corrected by ${votes} cooks.` });
        r.corrections = (r.corrections ?? 0) + 1;
        await putRecipe(r);
        promoted = true;
      }
    }
    return Response.json({ ok: true, votes, promoted, needed: PROMOTE() });
  }
  await addFeedback(recipeId, kind, message);
  return Response.json({ ok: true });
}
