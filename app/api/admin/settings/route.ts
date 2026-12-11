import { AI_TASKS, FIXED_SYSTEMS, MODEL_CHOICES, cleanSettings } from "@/lib/ai/tasks";
import { resolveTask } from "@/lib/ai/provider";
import { MODELS, textProviderName } from "@/lib/ai/config";
import { costOf } from "@/lib/ai/pricing";
import { getAISettings, saveAISettings } from "@/lib/server/settings";
import { hasDatabase } from "@/lib/server/db";
import { isAdmin } from "@/lib/server/admin";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

function guard(request: Request): Response | null {
  if (!allow(request, "admin", 20)) return Response.json({ error: "Slow down" }, { status: 429 });
  if (!process.env.ADMIN_PASSKEY) return Response.json({ error: "The admin passkey isn't set up on this server. Add ADMIN_PASSKEY and redeploy." }, { status: 503 });
  if (!isAdmin(request)) return Response.json({ error: "Wrong passkey" }, { status: 401 });
  return null;
}

/** What the admin sees: each AI task, its default, the current choice, and the model it will actually use now. */
async function view() {
  const settings = await getAISettings();
  const keys = { anthropic: Boolean(process.env.ANTHROPIC_API_KEY), openai: Boolean(process.env.OPENAI_API_KEY), browser: true };
  const primary = textProviderName();
  const tierModel = (provider: string, tier: "main" | "cheap") =>
    provider === "anthropic" ? (tier === "main" ? MODELS.claude() : MODELS.claudeCheap()) : tier === "main" ? MODELS.openai() : MODELS.openaiCheap();
  return {
    saved: hasDatabase() ? "database" : "memory",
    keys,
    choices: MODEL_CHOICES.map((c) => ({ ...c, available: keys[c.provider], perMillion: [costOf(c.model, 1e6, 0), costOf(c.model, 0, 1e6)] })),
    fixed: FIXED_SYSTEMS,
    tasks: AI_TASKS.map((t) => {
      const r = resolveTask(t.id, settings);
      return {
        ...t,
        current: settings[t.id] ?? t.defaultChoice,
        autoModel: primary && primary !== "openrouter" ? `${tierModel(primary, t.tier)} (${t.tier === "main" ? "main" : "cheap"} model from env)` : null,
        usingNow: r
          ? {
              provider: r.provider,
              model: t.id === "hearing" && (settings[t.id] ?? t.defaultChoice) === "auto-hearing" && r.provider === "openai" ? "browser, then gpt-4o-transcribe when it struggles" : (r.model ?? tierModel(r.provider, t.tier)),
              via: r.via,
            }
          : null,
      };
    }),
  };
}

export async function GET(request: Request) {
  return guard(request) ?? Response.json(await view());
}

/** Body: { task, choice } — choice is a model id from the task's options, or "default". */
export async function PUT(request: Request) {
  const denied = guard(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as { task?: string; choice?: string } | null;
  const task = AI_TASKS.find((t) => t.id === body?.task);
  if (!task || typeof body?.choice !== "string") return Response.json({ error: "Unknown task" }, { status: 400 });
  const next = { ...(await getAISettings()) };
  if (body.choice === "default") delete next[task.id];
  else if (cleanSettings({ [task.id]: body.choice })[task.id]) next[task.id] = body.choice;
  else return Response.json({ error: "That model isn't allowed for this task" }, { status: 400 });
  try {
    await saveAISettings(next);
  } catch {
    return Response.json({ error: "Couldn't save to the database" }, { status: 500 });
  }
  return Response.json(await view());
}
