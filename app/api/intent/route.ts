import { VOICE_INTENT_SCHEMA, VOICE_INTENT_SYSTEM, VOICE_INTENT_VERSION, type VoiceIntentOutput } from "@/lib/ai/prompts/voice_intent";
import { withClaudeFirst } from "@/lib/ai/provider";
import { MODELS } from "@/lib/ai/config";
import { CostTracker } from "@/lib/ai/cost";
import { allow } from "@/lib/server/rate-limit";
import { isDemoId } from "@/lib/demo";
import { redactPII } from "@/lib/safety";

export const runtime = "nodejs";

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, max).map((x: string) => x.slice(0, 60)) : []);

/**
 * What did the cook mean? Called only when the on-device orchestrator (lib/voiceRoute.ts) decides it needs the AI. Claude Haiku,
 * tiny prompt (~300 tokens), logged as "voice understanding" in the admin cost mix. Never stores the words.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ action: "none" }, { status: 400 });
  const text = redactPII(clip(body.text, 200)).trim();
  const recipeId = clip(body.recipeId, 80) || null;
  if (!text || text.split(/\s+/).length < 2) return Response.json({ action: "none" });
  if (isDemoId(recipeId)) return Response.json({ action: "none", demo: true }); // demo mode makes no AI calls
  if (!allow(request, "intent", 30)) return Response.json({ action: "none", limited: true }, { status: 429 });

  const ctx = [
    `Stage: ${clip(body.stage, 20) || "unknown"}`,
    body.step ? `Current step: ${clip(body.step, 240)}` : "",
    list(body.items, 40).length ? `Items on screen: ${list(body.items, 40).join("; ")}` : "",
    `Heard (best guess first): ${[text, ...list(body.alternatives, 3).map((a) => redactPII(a))].map((t) => `"${t}"`).join(" | ")}`,
  ]
    .filter(Boolean)
    .join("\n");
  const tracker = new CostTracker("intent", recipeId ?? undefined, "voice");
  try {
    // Claude Haiku (smallest, cheapest Claude) with thinking off for speed; OpenAI's cheap model if no Claude key.
    const out = await withClaudeFirst((p) =>
      p.generateStructured<VoiceIntentOutput>({
        label: VOICE_INTENT_VERSION,
        system: VOICE_INTENT_SYSTEM,
        tier: "cheap",
        model: MODELS.voiceIntent(),
        fast: true,
        maxTokens: 400,
        schema: VOICE_INTENT_SCHEMA as unknown as Record<string, unknown>,
        schemaName: "voice_intent",
        parts: [{ type: "text", text: ctx }],
        tracker,
      }),
    );
    return Response.json(out.confidence >= 0.45 ? out : { ...out, action: "none" });
  } catch {
    return Response.json({ action: "none" });
  }
}
