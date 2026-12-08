import "server-only";

/** Small in-memory, per-instance limiter keyed by visitor IP (never logged or stored). */
const buckets = new Map<string, number[]>();

export function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export function allow(request: Request, scope: string, max: number, windowMs = 60_000) {
  const key = `${scope}:${clientKey(request)}`;
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  const ok = recent.length < max;
  if (ok) recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 10_000) buckets.clear();
  return ok;
}

/** Daily quota for new (uncached) extractions — the cost guardrail. Cache hits are free and unlimited. */
export function allowDailyExtraction(request: Request) {
  const max = Number(process.env.DAILY_EXTRACTIONS_PER_USER || 15);
  return allow(request, "extract-day", max, 24 * 60 * 60 * 1000);
}
