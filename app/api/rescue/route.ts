import { RESCUE_PROBLEMS, RESCUE_SCHEMA, RESCUE_SYSTEM, RESCUE_VERSION, type RescueOutput } from "@/lib/ai/prompts/dadi_persona";
import { AIUnavailableError, withFallback } from "@/lib/ai/provider";
import { CostTracker } from "@/lib/ai/cost";
import { recipeContext, resolveRecipe } from "@/lib/server/recipe-input";
import { allow } from "@/lib/server/rate-limit";
import { redactPII } from "@/lib/safety";
import { isDemoId } from "@/lib/demo";

export const runtime = "nodejs";

/** Offline-safe first aid shown instantly while (or if) the AI answer is unavailable. */
const FIRST_AID: Record<string, RescueOutput> = {
  too_salty: { diagnosis: "Too much salt went in.", fixes: [{ title: "Dilute", how: "Add more of the base (water, cooked dal, or plain tomato puree) and simmer 5 minutes." }, { title: "Balance", how: "Stir in 2 tbsp curd or a squeeze of lemon, off the heat." }], comfort: "Happens to everyone, beta. We'll fix it.", stopNow: null },
  burnt: { diagnosis: "The bottom has caught.", fixes: [{ title: "Don't scrape", how: "Turn off the flame. Pour the top part into a clean pot without scraping the bottom." }, { title: "Mask the smell", how: "Add a little milk or curd and fresh coriander; taste before serving." }], comfort: "Don't worry — most of it is saved.", stopNow: "Turn the flame off now. If there is smoke from a pressure cooker, don't open it — let it cool." },
  too_watery: { diagnosis: "Too much liquid.", fixes: [{ title: "Reduce", how: "Cook uncovered on medium for 5–10 minutes, stirring." }, { title: "Thicken", how: "Mash a few spoons of dal/potato into it, or add 1 tsp besan mixed in water." }], comfort: "Easy fix, beta.", stopNow: null },
  too_thick: { diagnosis: "It has dried out a little.", fixes: [{ title: "Loosen", how: "Add hot water, 2–3 tbsp at a time, and stir." }, { title: "Re-season", how: "Taste again — added water dilutes salt." }], comfort: "Nothing lost, beta.", stopNow: null },
  too_spicy: { diagnosis: "Too much chilli.", fixes: [{ title: "Cool it", how: "Stir in 2–3 tbsp curd or cream off the heat." }, { title: "Stretch it", how: "Add more of the base (tomato, dal, potato) and a pinch of sugar." }], comfort: "Serve with plain rice and curd — it'll be lovely.", stopNow: null },
  too_sour: { diagnosis: "Too much tomato, lemon or curd.", fixes: [{ title: "Balance", how: "Add a pinch of sugar or jaggery and simmer 2 minutes." }, { title: "Soften", how: "A spoon of cream or a little milk rounds it off." }], comfort: "A tiny sweetness fixes most sourness.", stopNow: null },
  bland: { diagnosis: "It needs more seasoning.", fixes: [{ title: "Salt first", how: "Add a pinch of salt, stir, taste. Repeat slowly." }, { title: "Quick tadka", how: "Heat 1 tsp ghee, add jeera and a pinch of chilli, pour over." }], comfort: "Bland is the easiest problem, beta.", stopNow: null },
  curdled: { diagnosis: "The curd or milk split from heat or acid.", fixes: [{ title: "Off the heat", how: "Take the pan off and whisk hard for a minute." }, { title: "Smooth it", how: "Blend a portion, or stir in 1 tsp besan/cornflour mixed in water and heat gently." }], comfort: "It still tastes fine — it just looks grainy.", stopNow: "Lower the flame now." },
  undercooked: { diagnosis: "It needs more time.", fixes: [{ title: "Cover and cook", how: "Add a splash of water, cover, and cook on low 5 more minutes." }, { title: "Pressure cooker", how: "One more whistle for dal or beans." }], comfort: "Patience, beta — almost there.", stopNow: null },
  sticky: { diagnosis: "It's catching on the bottom.", fixes: [{ title: "Lower and loosen", how: "Lower the flame, add 2 tbsp water and scrape gently." }, { title: "Stir more", how: "Stir every minute from now on." }], comfort: "Caught it in time — well done.", stopNow: "Turn the flame to low now." },
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Bad request" }, { status: 400 });
  const problem = String(body.problem ?? "");
  const label = RESCUE_PROBLEMS[problem as keyof typeof RESCUE_PROBLEMS];
  const detail = typeof body.detail === "string" ? redactPII(body.detail.slice(0, 400)) : "";
  if (!label && !detail) return Response.json({ error: "Tell me what went wrong." }, { status: 400 });
  const recipe = await resolveRecipe(body);
  const fallback = FIRST_AID[problem] ?? null;
  // Demo mode: sample recipes get the offline first-aid answers (no AI, no cost).
  if (recipe && isDemoId(recipe.id)) {
    return Response.json({ ...(fallback ?? { diagnosis: "Let's slow down.", fixes: [{ title: "Lower the flame", how: "Turn the flame to low while we think." }, { title: "Taste", how: "Taste a little and tell me what feels off." }], comfort: "Breathe, beta.", stopNow: null }), demo: true });
  }
  if (!recipe || !allow(request, "rescue", 10)) return Response.json({ ...(fallback ?? { diagnosis: "Let's slow down.", fixes: [{ title: "Lower the flame", how: "Turn the flame to low while we think." }], comfort: "Breathe, beta.", stopNow: null }), offline: true });
  const tracker = new CostTracker("rescue", recipe.id);
  try {
    const out = await withFallback((p) =>
      p.generateStructured<RescueOutput>({
        label: RESCUE_VERSION,
        system: RESCUE_SYSTEM,
        tier: "cheap",
        maxTokens: 2500,
        schema: RESCUE_SCHEMA as unknown as Record<string, unknown>,
        schemaName: "rescue",
        parts: [{ type: "text", text: `${recipeContext(recipe, typeof body.stepIdx === "number" ? body.stepIdx : null)}\nPROBLEM: ${label ?? "other"}. ${detail ? `They say: "${detail}"` : ""}` }],
        tracker,
      }),
    );
    return Response.json(out);
  } catch (e) {
    if (fallback) return Response.json({ ...fallback, offline: true });
    return Response.json({ error: e instanceof AIUnavailableError ? "Dadi is resting." : "Couldn't reach Dadi." }, { status: 502 });
  }
}
