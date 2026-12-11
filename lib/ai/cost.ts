import "server-only";
import { costOf, priceKnown } from "./pricing";
import { currentSession, currentSink, currentTag, purposeOf, type AIPurpose, type AIStatus, type AITag } from "@/lib/telemetry/aiLog";
import { after } from "next/server";
import { recordCost } from "@/lib/server/store";

export interface CallRecord {
  label: string; // "extract_recipe.v1"
  provider: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  ms: number;
  ok: boolean;
  // Telemetry (lib/telemetry/aiLog.ts). Filled in automatically when a caller doesn't say.
  purpose?: AIPurpose;
  status?: AIStatus;
  errorCode?: string | null;
  cacheHit?: boolean;
  attempt?: 1 | 2; // 2 = an escalation (bigger model / higher video resolution)
  audioSeconds?: number | null; // speech to text / text to speech
  chars?: number | null; // text to speech
  priceKnown?: boolean;
  tag?: AITag;
  videoId?: string | null;
  sessionId?: string | null;
  errorMessage?: string | null; // provider's own reason, for evaluation reports (no keys); not stored in gk_costs
}

/** Collects every AI call for one user action (one recipe, one chat turn). Never stores prompt text. */
export class CostTracker {
  calls: CallRecord[] = [];
  /** channel: how the user asked — "voice" (hands-free) or "text" (typed/tapped). Lets the admin split Q&A cost by channel. */
  constructor(public readonly scope: string, public recipeKey?: string, public readonly channel: "voice" | "text" | null = null) {}

  add(r: Omit<CallRecord, "costUsd"> & { costUsd?: number }) {
    const rec: CallRecord = {
      ...r,
      costUsd: r.costUsd ?? costOf(r.model, r.tokensIn, r.tokensOut),
      purpose: r.purpose ?? purposeOf(this.scope, r.label),
      status: r.status ?? (r.ok ? "ok" : "error"),
      cacheHit: r.cacheHit ?? false,
      attempt: r.attempt ?? 1,
      priceKnown: r.priceKnown ?? (r.costUsd != null || priceKnown(r.model)),
      tag: r.tag ?? currentTag(),
      videoId: r.videoId ?? (this.recipeKey?.startsWith("yt_") ? this.recipeKey.slice(3) : null),
      sessionId: r.sessionId ?? currentSession(),
    };
    this.calls.push(rec);
    currentSink()?.push({ ...rec, scope: this.scope, recipeKey: this.recipeKey ?? null });
    // Never blocks or breaks the user flow, but must still land: on serverless hosts the function is frozen as soon as
    // the response is sent, so a plain fire-and-forget insert into Postgres is often lost. `after` keeps it alive.
    const write = recordCost({ scope: this.scope, recipeKey: this.recipeKey ?? null, channel: this.channel, ...rec }).catch(() => undefined);
    try {
      after(() => write);
    } catch {
      // Outside a request (scripts, tests): the promise simply runs.
    }
  }

  get totals() {
    return this.calls.reduce(
      (a, c) => ({ costUsd: a.costUsd + c.costUsd, tokensIn: a.tokensIn + c.tokensIn, tokensOut: a.tokensOut + c.tokensOut }),
      { costUsd: 0, tokensIn: 0, tokensOut: 0 },
    );
  }

  get models() {
    return [...new Set(this.calls.filter((c) => c.ok).map((c) => c.model))];
  }
}
