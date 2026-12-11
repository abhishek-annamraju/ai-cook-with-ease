import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

/**
 * AI call telemetry shared by the whole app. Every AI call goes through CostTracker.add (lib/ai/cost.ts), which
 * stamps it with the fields below and writes one row to gk_costs. Never prompt text, keys or personal data:
 * only counts, timings, model names and ids.
 */
export type AIPurpose =
  | "extract" | "postprocess" | "translate" | "modifier" | "qa" | "rescue"
  | "intent" | "stt" | "tts" | "safety" | "refusal_gate" | "eval_judge";
export type AIStatus = "ok" | "error" | "provider_error" | "timeout";
export type AITag = "prod" | "eval";

/** What a call was for, from the tracker scope and the prompt label ("extract" + "is_cooking_video.v1" → refusal_gate). */
export function purposeOf(scope: string, label: string): AIPurpose {
  if (/is_cooking_video|gate/.test(label)) return "refusal_gate";
  if (/eli5|enrich|cues/.test(label)) return "postprocess";
  if (/translate/.test(label) || scope === "translate") return "translate";
  if (/judge/.test(label)) return "eval_judge";
  const byScope: Record<string, AIPurpose> = { extract: "extract", modify: "modifier", nex: "qa", rescue: "rescue", intent: "intent", stt: "stt", tts: "tts" };
  return byScope[scope] ?? "qa";
}

/** A provider refusing for account reasons (billing, quota, permission) vs a plain failure or a timeout. */
export function statusOf(err: unknown, httpStatus?: number): { status: AIStatus; errorCode?: string } {
  if (httpStatus && [401, 402, 403, 429].includes(httpStatus)) return { status: "provider_error", errorCode: String(httpStatus) };
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? "");
  if (/TimeoutError|aborted|timed out/i.test(msg)) return { status: "timeout", errorCode: "timeout" };
  const code = msg.match(/\b(4\d\d|5\d\d)\b/)?.[1];
  if (code && ["401", "402", "403", "429"].includes(code)) return { status: "provider_error", errorCode: code };
  if (/RESOURCE_EXHAUSTED|quota|billing|credits/i.test(msg)) return { status: "provider_error", errorCode: code ?? "quota" };
  return { status: "error", errorCode: code };
}

/** Evaluation runs tag their calls "eval" (kept out of per-recipe cost); everything else is "prod". */
export type SinkRow = Record<string, unknown> & { costUsd: number; ms: number; status?: AIStatus; label: string };
const tagStore = new AsyncLocalStorage<{ tag: AITag; session?: string; sink?: SinkRow[] }>();
/** Run fn with every AI call tagged; with a sink, the calls are also collected there (an evaluation run's waterfall). */
export const runTagged = <T,>(tag: AITag, fn: () => T, session?: string, sink?: SinkRow[]): T => tagStore.run({ tag, session, sink }, fn);
export const currentTag = (): AITag => tagStore.getStore()?.tag ?? "prod";
export const currentSession = (): string | null => tagStore.getStore()?.session ?? null;
export const currentSink = (): SinkRow[] | null => tagStore.getStore()?.sink ?? null;
