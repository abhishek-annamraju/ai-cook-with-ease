import { dadiSystem, DADI_VERSION, type AgeBand } from "@/lib/ai/prompts/dadi_persona";
import { AIRefusalError, AIUnavailableError, withFallback } from "@/lib/ai/provider";
import { CostTracker } from "@/lib/ai/cost";
import { recipeContext, resolveRecipe } from "@/lib/server/recipe-input";
import { allow } from "@/lib/server/rate-limit";
import { hasProfanity, redactPII } from "@/lib/safety";
import { isDemoId } from "@/lib/demo";
import { demoDadiReply } from "@/lib/demo-canned";

export const runtime = "nodejs";

/** Dadi answers questions about the current step. Chats are not stored; only token counts are logged. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Bad request" }, { status: 400 });
  const recipe = await resolveRecipe(body);
  if (!recipe) return Response.json({ error: "Recipe not found" }, { status: 404 });
  const raw = Array.isArray(body.messages) ? (body.messages as Array<{ role: string; content: string }>) : [];
  const messages = raw
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-8)
    .map((m) => ({ role: m.role as "user" | "assistant", content: redactPII(m.content.slice(0, 600)) }));
  if (!messages.length || messages[messages.length - 1].role !== "user") return Response.json({ error: "Ask me something!" }, { status: 400 });
  const last = messages[messages.length - 1].content;
  if (hasProfanity(last)) return Response.json({ reply: "Arre beta, language! Dadi's kitchen is a clean kitchen. Now, what do you need help with?", mood: "concerned" });
  if (!allow(request, "dadi", 15)) return Response.json({ reply: "Ek minute, beta — let me catch my breath. Ask me again shortly.", mood: "thinking" }, { status: 429 });

  if (isDemoId(recipe.id)) return Response.json({ reply: demoDadiReply(recipe, typeof body.stepIdx === "number" ? body.stepIdx : null, last), mood: "happy", demo: true });
  const ageBand = (["young", "middle", "older"].includes(body.ageBand as string) ? body.ageBand : "young") as AgeBand;
  const language = (["en", "hi", "hinglish"].includes(body.language as string) ? body.language : "hinglish") as "en" | "hi" | "hinglish";
  const stepIdx = typeof body.stepIdx === "number" ? body.stepIdx : null;
  const tracker = new CostTracker("dadi", recipe.id);
  try {
    const reply = await withFallback((p) =>
      p.chat({
        label: DADI_VERSION,
        system: dadiSystem({ ageBand, talkLess: body.talkLess === true, language, recipeContext: recipeContext(recipe, stepIdx) }),
        messages,
        tier: "cheap",
        maxTokens: 1500,
        tracker,
      }),
    );
    const clean = reply.replace(/\*\*|__|^#+\s*|^\s*[-*•]\s+/gm, "").replace(/\n{2,}/g, "\n").trim();
    return Response.json({ reply: clean || "Hmm, say that again, beta?", mood: "happy" });
  } catch (e) {
    if (e instanceof AIRefusalError) return Response.json({ reply: "That's not something I can help with, beta. Let's get back to the pan!", mood: "concerned" });
    if (e instanceof AIUnavailableError) return Response.json({ reply: "Dadi is napping right now (no AI is set up). The recipe card still has everything you need.", mood: "thinking" });
    return Response.json({ reply: "My hearing aid is acting up — ask me once more?", mood: "concerned" }, { status: 502 });
  }
}
