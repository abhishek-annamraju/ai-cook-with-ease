import "server-only";
import { statusOf } from "@/lib/telemetry/aiLog";
import Anthropic from "@anthropic-ai/sdk";
import { MODELS, fallbackProviderName, textProviderName, type TextProviderName } from "./config";
import type { CostTracker } from "./cost";
import { MODEL_CHOICES, choiceById, taskById, type AITaskId, type ProviderId } from "./tasks";
import { getAIRoute, getAISettings } from "@/lib/server/settings";
import { openRouterSlug } from "./openrouter";

/**
 * One interface for every AI provider: generateStructured, chat, costOf (see ./pricing).
 *  - Claude (primary text reasoning), OpenAI (text + vision fallback), Gemini (watches YouTube URLs),
 *    OpenRouter (stub; switch with AI_PROVIDER=openrouter for final deployment).
 * Prompts never contain secrets; keys are read from env on the server only and never logged.
 */

export type Part =
  | { type: "text"; text: string }
  | { type: "image"; mediaType: string; base64: string }
  | { type: "youtube"; url: string };

export type Tier = "main" | "cheap";

export interface StructuredRequest {
  label: string; // prompt id + version, for cost logs
  system: string;
  parts: Part[];
  schema: Record<string, unknown>;
  schemaName: string;
  tier?: Tier;
  maxTokens?: number;
  /** Use this exact model instead of the tier's (set from the admin's AI models settings). */
  model?: string;
  /** Short, latency-sensitive calls (voice): no thinking. */
  fast?: boolean;
  tracker: CostTracker;
}

export interface ChatRequest {
  label: string;
  system: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  tier?: Tier;
  maxTokens?: number;
  tracker: CostTracker;
}

export interface AIProvider {
  name: TextProviderName | "gemini";
  generateStructured<T>(req: StructuredRequest): Promise<T>;
  chat(req: ChatRequest): Promise<string>;
}

export class AIUnavailableError extends Error {
  constructor(message = "No AI provider is configured.") {
    super(message);
  }
}

export class AIRefusalError extends Error {}

function parseJson<T>(text: string): T {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
  return JSON.parse(cleaned) as T;
}

// ---------------------------------------------------------------- Claude
let anthropicClient: Anthropic | null = null;
const anthropic = () => (anthropicClient ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1 }));

const claudeProvider: AIProvider = {
  name: "anthropic",
  async generateStructured<T>(req: StructuredRequest): Promise<T> {
    const model = req.model ?? (req.tier === "cheap" ? MODELS.claudeCheap() : MODELS.claude());
    const started = Date.now();
    try {
      const res = await anthropic().messages.create({
        model,
        max_tokens: req.maxTokens ?? 16000,
        ...(req.fast ? { thinking: { type: "disabled" as const } } : {}),
        system: req.system,
        output_config: { effort: "low", format: { type: "json_schema", schema: req.schema } },
        messages: [{ role: "user", content: req.parts.map(toClaudeBlock) }],
      });
      req.tracker.add({ label: req.label, provider: "anthropic", model, tokensIn: res.usage.input_tokens, tokensOut: res.usage.output_tokens, ms: Date.now() - started, ok: true });
      if (res.stop_reason === "refusal") throw new AIRefusalError("The model declined this request.");
      const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
      return parseJson<T>(text);
    } catch (e) {
      if (!(e instanceof AIRefusalError)) req.tracker.add({ label: req.label, provider: "anthropic", model, tokensIn: 0, tokensOut: 0, ms: Date.now() - started, ok: false, ...statusOf(e, (e as { status?: number }).status) });
      throw e;
    }
  },
  async chat(req: ChatRequest): Promise<string> {
    const model = req.tier === "main" ? MODELS.claude() : MODELS.claudeCheap();
    const started = Date.now();
    const res = await anthropic().messages.create({
      model,
      max_tokens: req.maxTokens ?? 1200,
      system: req.system,
      output_config: { effort: "low" },
      messages: req.messages,
    });
    req.tracker.add({ label: req.label, provider: "anthropic", model, tokensIn: res.usage.input_tokens, tokensOut: res.usage.output_tokens, ms: Date.now() - started, ok: true });
    if (res.stop_reason === "refusal") throw new AIRefusalError("declined");
    return res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
  },
};

function toClaudeBlock(p: Part): Anthropic.ContentBlockParam {
  if (p.type === "image") {
    return { type: "image", source: { type: "base64", media_type: p.mediaType as "image/jpeg", data: p.base64 } };
  }
  if (p.type === "youtube") return { type: "text", text: `Video URL (not watchable here): ${p.url}` };
  return { type: "text", text: p.text };
}

// ---------------------------------------------------------------- OpenAI-compatible (OpenAI + OpenRouter)
function openAICompatible(name: "openai" | "openrouter"): AIProvider {
  const base = name === "openai" ? "https://api.openai.com/v1" : process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1"; // base override: tests, or a gateway in front
  const key = () => (name === "openai" ? process.env.OPENAI_API_KEY : process.env.OPENROUTER_API_KEY);
  const model = (tier?: Tier, forChat = false) => {
    if (name === "openrouter") return MODELS.openrouter();
    if (forChat) return tier === "main" ? MODELS.openai() : MODELS.openaiCheap();
    return tier === "cheap" ? MODELS.openaiCheap() : MODELS.openai();
  };
  async function call(label: string, m: string, body: Record<string, unknown>, tracker: CostTracker) {
    const started = Date.now();
    const send = (b: Record<string, unknown>) =>
      fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key()}`,
          ...(name === "openrouter" ? { "X-Title": "Cook with nex" } : {}),
        },
        // OpenRouter: ask for the exact cost of the call, so the budget is tracked in real dollars.
        body: JSON.stringify({ model: m, ...b, ...(name === "openrouter" ? { usage: { include: true } } : {}) }),
        signal: AbortSignal.timeout(120_000),
      });
    let res = await send(body);
    // Some OpenRouter models don't take strict JSON schemas: ask for plain JSON instead, with the schema in the prompt.
    const rf = body.response_format as { type?: string; json_schema?: { schema?: unknown } } | undefined;
    if (!res.ok && name === "openrouter" && res.status === 400 && rf?.type === "json_schema") {
      const msgs = body.messages as Array<{ role: string; content: unknown }>;
      res = await send({
        ...body,
        response_format: { type: "json_object" },
        messages: msgs.map((x, i) => (i === 0 && x.role === "system" ? { ...x, content: `${x.content}\n\nReply with ONLY a JSON object matching this JSON schema:\n${JSON.stringify(rf.json_schema?.schema)}` } : x)),
      });
    }
    if (!res.ok) {
      tracker.add({ label, provider: name, model: m, tokensIn: 0, tokensOut: 0, ms: Date.now() - started, ok: false, ...statusOf(null, res.status) });
      const why = await res.json().then((j: { error?: { message?: string } }) => j.error?.message ?? "").catch(() => "");
      throw new Error(`${name} API error ${res.status}${why ? `: ${why.slice(0, 160)}` : ""}`);
    }
    const json = (await res.json()) as {
      choices: Array<{ message: { content: string | null; refusal?: string | null }; finish_reason: string }>;
      usage?: { prompt_tokens: number; completion_tokens: number; cost?: number };
    };
    tracker.add({
      label,
      provider: name,
      model: m,
      tokensIn: json.usage?.prompt_tokens ?? 0,
      tokensOut: json.usage?.completion_tokens ?? 0,
      ms: Date.now() - started,
      ok: true,
      ...(typeof json.usage?.cost === "number" ? { costUsd: json.usage.cost } : {}),
    });
    const msg = json.choices[0]?.message;
    if (msg?.refusal) throw new AIRefusalError("declined");
    return msg?.content ?? "";
  }
  return {
    name,
    async generateStructured<T>(req: StructuredRequest): Promise<T> {
      const m = req.model || model(req.tier);
      const content = req.parts.map((p) =>
        p.type === "image"
          ? { type: "image_url", image_url: { url: `data:${p.mediaType};base64,${p.base64}` } }
          : { type: "text", text: p.type === "youtube" ? `Video URL (not watchable here): ${p.url}` : p.text },
      );
      const text = await call(
        req.label,
        m,
        {
          max_completion_tokens: req.maxTokens ?? 16000,
          ...(name === "openai" ? { reasoning_effort: "low" } : {}),
          messages: [
            { role: "system", content: req.system },
            { role: "user", content },
          ],
          response_format: { type: "json_schema", json_schema: { name: req.schemaName, strict: true, schema: req.schema } },
        },
        req.tracker,
      );
      return parseJson<T>(text);
    },
    async chat(req: ChatRequest): Promise<string> {
      const m = model(req.tier, true);
      const text = await call(
        req.label,
        m,
        {
          max_completion_tokens: req.maxTokens ?? 1200,
          ...(name === "openai" ? { reasoning_effort: "low" } : {}),
          messages: [{ role: "system", content: req.system }, ...req.messages],
        },
        req.tracker,
      );
      return text.trim();
    },
  };
}

// ---------------------------------------------------------------- Gemini (video understanding)
/**
 * Gemini accepts a YouTube URL directly as video input (frames + audio), so we never download or
 * re-host video. Low media resolution first; the escalation model + default resolution on retry.
 */
export const geminiProvider = {
  name: "gemini" as const,
  async generateStructured<T>(req: StructuredRequest & { escalate?: boolean }): Promise<T> {
    const model = req.escalate ? MODELS.geminiEscalation() : MODELS.gemini();
    const started = Date.now();
    const parts = req.parts.map((p) =>
      p.type === "youtube"
        ? { fileData: { fileUri: p.url, mimeType: "video/*" } }
        : p.type === "image"
          ? { inlineData: { mimeType: p.mediaType, data: p.base64 } }
          : { text: p.text },
    );
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: req.schema,
            maxOutputTokens: req.maxTokens ?? 16000,
            mediaResolution: req.escalate ? "MEDIA_RESOLUTION_MEDIUM" : "MEDIA_RESOLUTION_LOW",
          },
        }),
        signal: AbortSignal.timeout(180_000),
      });
    } catch (e) {
      // No answer at all (network, timeout): still a logged call, so the cost and failure views see it.
      req.tracker.add({ label: req.label, provider: "gemini", model, tokensIn: 0, tokensOut: 0, ms: Date.now() - started, ok: false, attempt: req.escalate ? 2 : 1, ...statusOf(e) });
      throw e;
    }
    if (!res.ok) {
      // Gemini's own reason (never the key) so the logs say what broke: bad model name, schema, quota, video access…
      const why = await res.json().then((j: { error?: { message?: string; status?: string } }) => `${j.error?.status ?? ""} ${j.error?.message ?? ""}`.trim()).catch(() => "");
      req.tracker.add({ label: req.label, provider: "gemini", model, tokensIn: 0, tokensOut: 0, ms: Date.now() - started, ok: false, attempt: req.escalate ? 2 : 1, errorMessage: why.slice(0, 200), ...statusOf(null, res.status) });
      throw new Error(`gemini API error ${res.status}${why ? `: ${why.slice(0, 200)}` : ""}`);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
    };
    req.tracker.add({
      label: req.label,
      provider: "gemini",
      model,
      tokensIn: json.usageMetadata?.promptTokenCount ?? 0,
      tokensOut: (json.usageMetadata?.candidatesTokenCount ?? 0) + (json.usageMetadata?.thoughtsTokenCount ?? 0),
      ms: Date.now() - started,
      ok: true,
      attempt: req.escalate ? 2 : 1,
    });
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text) throw new Error(`gemini returned no content (${json.candidates?.[0]?.finishReason ?? "unknown"})`);
    return parseJson<T>(text);
  },
};

const PROVIDERS: Record<TextProviderName, AIProvider> = {
  anthropic: claudeProvider,
  openai: openAICompatible("openai"),
  openrouter: openAICompatible("openrouter"),
};

export function textProvider(): AIProvider {
  const name = textProviderName();
  if (!name) throw new AIUnavailableError();
  return PROVIDERS[name];
}

const hasKey = (p: ProviderId) => p === "browser" || Boolean(p === "anthropic" ? process.env.ANTHROPIC_API_KEY : process.env.OPENAI_API_KEY);

/** The model a task will use right now, given the admin setting and which keys exist (also shown in the admin). */
export function resolveTask(taskId: AITaskId, settings: Partial<Record<AITaskId, string>>): { provider: ProviderId; model?: string; via: "setting" | "default" | "fallback" } | null {
  const task = taskById(taskId);
  if (!task) return null;
  const chosen = settings[taskId] ?? task.defaultChoice;
  const c = chosen === "auto" ? null : choiceById(chosen);
  // Hearing: OpenAI transcription if chosen and keyed, else the free browser recognition.
  if (taskId === "speaking") {
    return c && c.provider === "openai" && hasKey("openai")
      ? { provider: "openai", model: c.model, via: settings[taskId] ? "setting" : "default" }
      : { provider: "browser", model: "speech-synthesis", via: c?.provider === "openai" ? "fallback" : settings[taskId] ? "setting" : "default" };
  }
  if (taskId === "hearing") {
    // Auto: the browser listens; OpenAI (gpt-4o-transcribe) re-hears only the phrases it got wrong.
    if (chosen === "auto-hearing")
      return hasKey("openai") ? { provider: "openai", model: "gpt-4o-transcribe", via: settings[taskId] ? "setting" : "default" } : { provider: "browser", model: "web-speech", via: "fallback" };
    return c && c.provider === "openai" && hasKey("openai")
      ? { provider: "openai", model: c.model, via: settings[taskId] ? "setting" : "default" }
      : { provider: "browser", model: "web-speech", via: c?.provider === "browser" ? (settings[taskId] ? "setting" : "default") : "fallback" };
  }
  if (c && hasKey(c.provider)) return { provider: c.provider, model: c.model, via: settings[taskId] ? "setting" : "default" };
  // Chosen provider has no key (or "auto"): the deployment's primary provider at the task's tier.
  const primary = textProviderName();
  if (!primary || primary === "openrouter") return null; // OpenRouter deployments keep their env model
  // For the cheapest-only tasks, keep it cheapest on the other provider too.
  const cheapest = c && task.options.length <= 2 ? MODEL_CHOICES.find((x) => x.provider === primary && task.options.includes(x.id)) : undefined;
  return { provider: primary, model: cheapest?.model, via: c ? "fallback" : "default" };
}

/**
 * Runs an AI task on the model the admin chose for it (AI models tab), falling back to the other provider on an
 * outage. `model` is undefined when the provider's own default for the tier should be used.
 */
export async function withTask<T>(taskId: AITaskId, fn: (p: AIProvider, model?: string) => Promise<T>): Promise<T> {
  const pick = resolveTask(taskId, await getAISettings());
  // Admin → AI route = OpenRouter: the same model, called through OpenRouter (one key, one budget). Any failure there
  // falls back to the existing direct route below, so cooking never stops because of the gateway.
  if ((await getAIRoute()) === "openrouter" && process.env.OPENROUTER_API_KEY && pick?.provider !== "browser") {
    const task = taskById(taskId);
    const provider = pick?.provider ?? textProviderName() ?? "anthropic";
    const tierModel = provider === "openai" ? (task?.tier === "main" ? MODELS.openai() : MODELS.openaiCheap()) : task?.tier === "main" ? MODELS.claude() : MODELS.claudeCheap();
    try {
      return await fn(PROVIDERS.openrouter, openRouterSlug(provider, pick?.model ?? tierModel));
    } catch (e) {
      if (e instanceof AIRefusalError) throw e;
      console.error(`ai: openrouter failed for ${taskId} (${e instanceof Error ? e.message.slice(0, 120) : "error"}); using the direct route`);
    }
  }
  if (!pick || pick.provider === "browser" || !hasKey(pick.provider)) return withFallback((p) => fn(p));
  try {
    return await fn(PROVIDERS[pick.provider as TextProviderName], pick.model);
  } catch (e) {
    if (e instanceof AIRefusalError || e instanceof SyntaxError) throw e;
    const other: ProviderId = pick.provider === "anthropic" ? "openai" : "anthropic";
    if (!hasKey(other)) throw e;
    console.error(`ai: ${pick.provider} failed for ${taskId} (${e instanceof Error ? e.message.slice(0, 80) : "error"}); falling back to ${other}`);
    return fn(PROVIDERS[other]);
  }
}

/** Runs on the primary provider; on an outage (not a refusal) retries once on the fallback provider. */
export async function withFallback<T>(fn: (p: AIProvider) => Promise<T>): Promise<T> {
  const primaryName = textProviderName();
  if (!primaryName) throw new AIUnavailableError();
  try {
    return await fn(PROVIDERS[primaryName]);
  } catch (e) {
    if (e instanceof AIRefusalError || e instanceof SyntaxError) throw e;
    const fb = fallbackProviderName(primaryName);
    if (!fb) throw e;
    console.error(`ai: ${primaryName} failed (${e instanceof Error ? e.message.slice(0, 80) : "error"}); falling back to ${fb}`);
    return fn(PROVIDERS[fb]);
  }
}
