import { MODIFIERS, MODIFIER_SCHEMA, MODIFIER_SYSTEM, MODIFIER_VERSION, type ModifierId, type ModifierOutput } from "@/lib/ai/prompts/modifier";
import { AIUnavailableError, withTask } from "@/lib/ai/provider";
import { CostTracker } from "@/lib/ai/cost";
import { applyModifier } from "@/lib/recipe/modify";
import { resolveRecipe } from "@/lib/server/recipe-input";
import { allow } from "@/lib/server/rate-limit";
import { isDemoId } from "@/lib/demo";
import { demoModifierDiff } from "@/lib/demo-canned";

export const runtime = "nodejs";
const cache = new Map<string, ModifierOutput>();

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Bad request" }, { status: 400 });
  const mod = body.modifier as ModifierId;
  if (!MODIFIERS[mod]) return Response.json({ error: "Unknown modifier" }, { status: 400 });
  const recipe = await resolveRecipe(body);
  if (!recipe) return Response.json({ error: "Recipe not found" }, { status: 404 });
  // Demo mode: sample recipes get a rule-based diff (no AI, no cost) through the same applyModifier.
  if (isDemoId(recipe.id)) return Response.json({ ...applyModifier(recipe, mod, demoModifierDiff(recipe, mod)), demo: true });
  const key = `${recipe.id}:${mod}`;
  let diff = cache.get(key);
  if (!diff) {
    if (!allow(request, "modify", 10)) return Response.json({ error: "Slow down a little." }, { status: 429 });
    const tracker = new CostTracker("modify", recipe.id);
    const payload = {
      goal: MODIFIERS[mod].brief,
      dietTags: recipe.dietTags,
      ingredients: recipe.ingredients.map((i) => ({ id: i.id, name: i.nameEn, qty: i.qty, unit: i.unit, said: i.qtyRaw })),
      steps: recipe.steps.map((s) => ({ idx: s.idx, text: s.text })),
    };
    try {
      diff = await withTask("versions", (p, model) =>
        p.generateStructured<ModifierOutput>({
          label: MODIFIER_VERSION,
          system: MODIFIER_SYSTEM,
          tier: "main",
          model,
          schema: MODIFIER_SCHEMA as unknown as Record<string, unknown>,
          schemaName: "modifier",
          parts: [{ type: "text", text: JSON.stringify(payload) }],
          tracker,
        }),
      );
      cache.set(key, diff);
      if (cache.size > 2000) cache.clear();
    } catch (e) {
      if (e instanceof AIUnavailableError) return Response.json({ error: "nex is resting — try later." }, { status: 503 });
      return Response.json({ error: "Couldn't adapt it this time. Try again." }, { status: 502 });
    }
  }
  return Response.json(applyModifier(recipe, mod, diff));
}
