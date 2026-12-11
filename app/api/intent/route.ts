import {
  VOICE_FIX_SCHEMA, VOICE_FIX_SYSTEM, VOICE_FIX_VERSION, VOICE_INTENT_SCHEMA, VOICE_INTENT_SYSTEM, VOICE_INTENT_VERSION,
  type VoiceFixOutput, type VoiceIntentOutput,
} from "@/lib/ai/prompts/voice_intent";
import { withTask } from "@/lib/ai/provider";
import { CostTracker } from "@/lib/ai/cost";
import { allow } from "@/lib/server/rate-limit";
import { redactPII } from "@/lib/safety";

export const runtime = "nodejs";

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
const list = (v: unknown, max: number, len = 60) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, max).map((x: string) => x.slice(0, len)) : []);

/**
 * What did the cook mean? Called only when the on-device orchestrator (lib/voiceRoute.ts) decides it needs the AI. Claude Haiku,
 * tiny prompt (~300 tokens), logged as "voice understanding" in the admin cost mix. Never stores the words.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ action: "none" }, { status: 400 });
  const text = redactPII(clip(body.text, 200)).trim();
  const recipeId = clip(body.recipeId, 80) || null;
  const fix = body.fix && typeof body.fix === "object" ? (body.fix as Record<string, unknown>) : null;
  if (!text || (!fix && text.split(/\s+/).length < 2)) return Response.json({ action: "none" });
  if (!allow(request, "intent", 30)) return Response.json({ action: "none", limited: true }, { status: 429 });

  const sc = body.screen && typeof body.screen === "object" ? (body.screen as Record<string, unknown>) : null;
  const ctx = [
    sc ? `Cooking: ${clip(sc.dish, 120)}` : "",
    sc ? `Page: ${clip(sc.page, 60)}` : `Stage: ${clip(body.stage, 20) || "unknown"}`,
    sc?.now ? `This step: ${clip(sc.now, 260)}` : body.step ? `Current step: ${clip(body.step, 240)}` : "",
    sc?.next ? `Next step: ${clip(sc.next, 160)}` : "",
    sc && list(sc.steps, 40, 56).length ? `All steps: ${list(sc.steps, 40, 56).join(" | ")}` : "",
    sc && list(sc.ingredients, 30).length ? `Ingredients: ${list(sc.ingredients, 30).join("; ")}` : "",
    sc && list(sc.actions, 25).length ? `Buttons and voice actions here: ${list(sc.actions, 25, 120).join("; ")}` : "",
    sc && list(sc.state, 10).length ? `State: ${list(sc.state, 10, 80).join("; ")}` : "",
    list(body.recent, 4).length ? `Recent exchanges (oldest first): ${list(body.recent, 4, 300).map((x) => redactPII(x)).join(" | ")}` : "",
    list(body.items, 40).length ? `Items on screen: ${list(body.items, 40).join("; ")}` : "",
    `Heard (best guess first): ${[text, ...list(body.alternatives, 3).map((a) => redactPII(a))].map((t) => `"${t}"`).join(" | ")}`,
  ]
    .filter(Boolean)
    .join("\n");
  const tracker = new CostTracker("intent", recipeId ?? undefined, "voice");

  // A correction: "no no, I meant…" right after the app acted. Stronger model (Voice corrections in the admin).
  if (fix) {
    const fixCtx = [
      ctx.replace(/^Heard.*$/m, ""),
      `First they said (best guess first): ${[clip(fix.said, 200), ...list(fix.alternatives, 3)].map((t) => `"${redactPII(t)}"`).join(" | ")}`,
      `The app then did: ${clip(fix.did, 300)}`,
      `Now they say: "${text}"`,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      const out = await withTask("voiceFix", (p, model) =>
        p.generateStructured<VoiceFixOutput>({
          label: VOICE_FIX_VERSION,
          system: VOICE_FIX_SYSTEM,
          tier: "main",
          model,
          fast: true,
          maxTokens: 600,
          schema: VOICE_FIX_SCHEMA as unknown as Record<string, unknown>,
          schemaName: "voice_fix",
          parts: [{ type: "text", text: fixCtx }],
          tracker,
        }),
      );
      return Response.json(out.confidence >= 0.45 ? out : { ...out, action: "none" });
    } catch {
      return Response.json({ action: "none", undo: false, reply: "" });
    }
  }

  try {
    // Default: Claude Haiku (smallest, cheapest Claude), thinking off for speed; OpenAI nano if no Claude key. Admin can switch.
    const out = await withTask("voiceIntent", (p, model) =>
      p.generateStructured<VoiceIntentOutput>({
        label: VOICE_INTENT_VERSION,
        system: VOICE_INTENT_SYSTEM,
        tier: "cheap",
        model,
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
