import "server-only";
import { costOf } from "./pricing";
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
}

/** Collects every AI call for one user action (one recipe, one chat turn). Never stores prompt text. */
export class CostTracker {
  calls: CallRecord[] = [];
  /** channel: how the user asked — "voice" (hands-free) or "text" (typed/tapped). Lets the admin split Q&A cost by channel. */
  constructor(public readonly scope: string, public recipeKey?: string, public readonly channel: "voice" | "text" | null = null) {}

  add(r: Omit<CallRecord, "costUsd"> & { costUsd?: number }) {
    const rec: CallRecord = { ...r, costUsd: r.costUsd ?? costOf(r.model, r.tokensIn, r.tokensOut) };
    this.calls.push(rec);
    // Fire and forget: cost logging must never break the user flow.
    void recordCost({ scope: this.scope, recipeKey: this.recipeKey ?? null, channel: this.channel, ...rec }).catch(() => undefined);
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
