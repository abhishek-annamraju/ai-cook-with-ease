import { CHAT_SCHEMA, NEX_VERSION, nexSystem, type AgeBand, type ChatOutput } from "@/lib/ai/prompts/nex_persona";
import { AIRefusalError, AIUnavailableError, withTask } from "@/lib/ai/provider";
import { CostTracker } from "@/lib/ai/cost";
import { recipeContext, resolveRecipe } from "@/lib/server/recipe-input";
import { allow } from "@/lib/server/rate-limit";
import { hasProfanity, redactPII } from "@/lib/safety";
import { isDemoId } from "@/lib/demo";
import { demoNexReply } from "@/lib/demo-canned";
import { CHAT_MOODS, moodFromText, type NexMood } from "@/lib/nex";

export const runtime = "nodejs";

/** nex answers questions about the current step, with a mood for its face. Chats are not stored; only token counts are logged. */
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
  const stepIdx = typeof body.stepIdx === "number" ? body.stepIdx : null;
  if (hasProfanity(last)) return Response.json({ reply: "Let's keep the kitchen friendly! What do you need help with?", mood: "oops" });
  // Demo recipes use the cheap AI too (answers need understanding: "no lal mirch, I have hari mirch"); the rule-based
  // reply is only the fallback when no AI is available or it fails.
  const demo = isDemoId(recipe.id);
  const canned = () => {
    const reply = demoNexReply(recipe, stepIdx, last);
    return Response.json({ reply, mood: moodFromText(reply), demo: true });
  };
  if (!allow(request, "nex", 15)) return Response.json({ reply: "One moment — let me catch my breath. Ask me again shortly.", mood: "waiting" }, { status: 429 });

  const ageBand = (["young", "middle", "older"].includes(body.ageBand as string) ? body.ageBand : "young") as AgeBand;
  const language = (["en", "hi", "hinglish"].includes(body.language as string) ? body.language : "en") as "en" | "hi" | "hinglish";
  const tracker = new CostTracker("nex", recipe.id, body.channel === "voice" ? "voice" : "text");
  try {
    const transcript = messages.map((m) => `${m.role === "user" ? "Cook" : "nex"}: ${m.content}`).join("\n");
    const out = await withTask("chat", (p, model) =>
      p.generateStructured<ChatOutput>({
        label: NEX_VERSION,
        system: nexSystem({ ageBand, talkLess: body.talkLess === true, language, recipeContext: recipeContext(recipe, stepIdx) }),
        tier: "cheap",
        model,
        maxTokens: 1500,
        schema: CHAT_SCHEMA as unknown as Record<string, unknown>,
        schemaName: "nex_reply",
        parts: [{ type: "text", text: `Conversation so far (reply to the cook's last message):\n${transcript}` }],
        tracker,
      }),
    );
    const clean = (out.reply ?? "").replace(/\*\*|__|^#+\s*|^\s*[-*•]\s+/gm, "").replace(/\n{2,}/g, "\n").trim();
    const mood: NexMood = CHAT_MOODS.includes(out.mood) ? out.mood : moodFromText(clean);
    return Response.json({ reply: clean || "Hmm, say that again?", mood });
  } catch (e) {
    if (demo && !(e instanceof AIRefusalError)) return canned();
    if (e instanceof AIRefusalError) return Response.json({ reply: "That's not something I can help with. Let's get back to the pan!", mood: "unsure" });
    if (e instanceof AIUnavailableError) return Response.json({ reply: "I'm resting right now (no AI is set up). The recipe has everything you need.", mood: "sleepy" });
    return Response.json({ reply: "I didn't quite catch that — ask me once more?", mood: "confused" }, { status: 502 });
  }
}
