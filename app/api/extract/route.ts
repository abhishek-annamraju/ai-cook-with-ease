import { isAdmin } from "@/lib/server/admin";
import { extractRecipe, type ExtractInput } from "@/lib/extract/pipeline";
import { allow, allowDailyExtraction } from "@/lib/server/rate-limit";
import type { StreamEvent } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300; // video understanding can take a while

function parseInput(body: unknown): ExtractInput | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const s = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : null);
  if (typeof b.url === "string") return { kind: "url", url: b.url.slice(0, 2000), retry: b.retry === true };
  if (typeof b.text === "string")
    return { kind: "text", text: b.text.slice(0, 50_000), sourceUrl: s(b.sourceUrl, 2000), creatorName: s(b.creatorName, 120), ownRecipe: b.ownRecipe === true, retry: b.retry === true };
  if (typeof b.imageBase64 === "string" && typeof b.mediaType === "string")
    return { kind: "image", base64: b.imageBase64, mediaType: b.mediaType, sourceUrl: s(b.sourceUrl, 2000), creatorName: s(b.creatorName, 120), ownRecipe: b.ownRecipe === true };
  return null;
}

/** Streams newline-delimited JSON events: progress lines in Dadi's voice, then done or error. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ type: "error", code: "bad_url", message: "I couldn't read that request." }, { status: 400 });
  }
  const input = parseInput(body);
  if (!input) return Response.json({ type: "error", code: "bad_url", message: "Paste a link, some text or a photo." }, { status: 400 });
  // The eval harness (eval/run.ts) sends the admin passkey to skip per-user limits.
  const evalRun = isAdmin(request);
  if (!evalRun && !allow(request, "extract", 6)) {
    return Response.json({ type: "error", code: "rate_limited", message: "Slow down, beta! Give me a minute.", hint: "Try again shortly." }, { status: 429 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: StreamEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        for await (const event of extractRecipe(input, { allowCostlyWork: () => evalRun || allowDailyExtraction(request) })) send(event);
      } catch {
        send({ type: "error", code: "internal", message: "Something went wrong.", hint: "Please try again." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
