import { resolveTask } from "@/lib/ai/provider";
import { getAISettings } from "@/lib/server/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Which hearing engine the browser should use (admin → AI models → Speech to text). Public: no secrets. */
export async function GET() {
  const r = resolveTask("hearing", await getAISettings());
  const hearing = r && r.provider === "openai" ? `openai:${r.model}` : "browser";
  return Response.json({ hearing }, { headers: { "cache-control": "no-store" } });
}
