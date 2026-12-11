import { resolveTask } from "@/lib/ai/provider";
import { getAISettings } from "@/lib/server/settings";
import { AI_TASKS } from "@/lib/ai/tasks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Which hearing engine the browser should use (admin → AI models → Speech to text). Public: no secrets. */
export async function GET() {
  const settings = await getAISettings();
  const chosen = settings.hearing ?? AI_TASKS.find((t) => t.id === "hearing")!.defaultChoice;
  const r = resolveTask("hearing", settings);
  const hearing = r?.provider !== "openai" ? "browser" : chosen === "auto-hearing" ? "auto" : `openai:${r.model}`;
  const sp = resolveTask("speaking", settings);
  const speaking = sp?.provider === "openai" ? "openai" : "browser";
  return Response.json({ hearing, speaking }, { headers: { "cache-control": "no-store" } });
}
