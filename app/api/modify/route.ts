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
  // One version or several at once ("no onion-garlic" + "less oil"): one combined request, cached per combination.
  const asked = Array.isArray(body.modifiers) ? body.modifiers : [body.modifier];
  const mods = [...new Set(asked.filter((m): m is ModifierId => typeof m === "string" && m in MODIFIERS))].sort().slice(0, 4);
  if (!mods.length || mods.length !== new Set(asked).size) return Response.json({ error: "Unknown modifier" }, { status: 400 });
  const mod = mods.join("+");
  const recipe = await resolveRecipe(body);
  if (!recipe) return Response.json({ error: "Recipe not found" }, { status: 404 });
  // Demo mode: sample recipes get a rule-based diff (no AI, no cost) through the same applyModifier.
  if (isDemoId(recipe.id)) {
    // Rule-based diffs, one after another (each sees the previous one's result).
    let out = { recipe, summary: "", notes: [] as string[], possible: true };
    const summaries: string[] = [];
    for (const m of mods) {
      const step = applyModifier(out.recipe, m, demoModifierDiff(out.recipe, m));
      if (!step.possible) return Response.json({ ...step, recipe, demo: true });
      out = { ...step, notes: [...out.notes, ...step.notes] };
      summaries.push(step.summary);
    }
    return Response.json({ ...out, summary: summaries.join(" "), mod, demo: true });
  }
  const key = `${recipe.id}:${mod}`;
  let diff = cache.get(key);
  if (!diff) {
    if (!allow(request, "modify", 10)) return Response.json({ error: "Slow down a little." }, { status: 429 });
    const tracker = new CostTracker("modify", recipe.id);
    const payload = {
      goal: mods.length === 1 ? MODIFIERS[mods[0]].brief : `Apply ALL of these together, consistently: ${mods.map((m) => MODIFIERS[m].brief).join(" AND ")}`,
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
  return Response.json({ ...applyModifier(recipe, mod, diff), mod });
}
