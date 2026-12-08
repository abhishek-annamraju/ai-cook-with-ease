import { RESCUE_PROBLEMS, RESCUE_SCHEMA, RESCUE_SYSTEM, RESCUE_VERSION, type RescueOutput } from "@/lib/ai/prompts/dadi_persona";
import { AIUnavailableError, withFallback } from "@/lib/ai/provider";
import { CostTracker } from "@/lib/ai/cost";
import { recipeContext, resolveRecipe } from "@/lib/server/recipe-input";
import { allow } from "@/lib/server/rate-limit";
import { redactPII } from "@/lib/safety";

export const runtime = "nodejs";

/** Offline-safe first aid shown instantly while (or if) the AI answer is unavailable. */
const FIRST_AID: Record<string, RescueOutput> = {
  too_salty: { diagnosis: "Too much salt went in.", fixes: [{ title: "Dilute", how: "Add more of the base (water, cooked dal, or plain tomato puree) and simmer 5 minutes." }, { title: "Balance", how: "Stir in 2 tbsp curd or a squeeze of lemon, off the heat." }], comfort: "Happens to everyone, beta. We'll fix it.", stopNow: null },
  burnt: { diagnosis: "The bottom has caught.", fixes: [{ title: "Don't scrape", how: "Turn off the flame. Pour the top part into a clean pot without scraping the bottom." }, { title: "Mask the smell", how: "Add a little milk or curd and fresh coriander; taste before serving." }], comfort: "Don't worry — most of it is saved.", stopNow: "Turn the flame off now. If there is smoke from a pressure cooker, don't open it — let it cool." },
  too_watery: { diagnosis: "Too much liquid.", fixes: [{ title: "Reduce", how: "Cook uncovered on medium for 5–10 minutes, stirring." }, { title: "Thicken", how: "Mash a few spoons of dal/potato into it, or add 1 tsp besan mixed in water." }], comfort: "Easy fix, beta.", stopNow: null },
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
