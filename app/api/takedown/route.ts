import { recipeKeyForUrl } from "@/lib/extract/pipeline";
import { addTakedown, hideRecipe } from "@/lib/server/store";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

/**
 * Creator takedown. We hide the recipe right away (creator first) and keep the request for review.
 * Abuse risk (anyone can hide a recipe) is accepted for v0.1 and noted in docs/RISKS.md.
 */
export async function POST(request: Request) {
  if (!allow(request, "takedown", 3)) return Response.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const url = typeof body?.url === "string" ? body.url.trim().slice(0, 500) : "";
  const contact = typeof body?.contact === "string" ? body.contact.trim().slice(0, 200) : "";
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 1000) : null;
  if (!url || !contact) return Response.json({ error: "Please give the video link and a way to reach you." }, { status: 400 });
  const key = recipeKeyForUrl(url);
  if (!key) return Response.json({ error: "That doesn't look like a YouTube or web link." }, { status: 400 });
  await addTakedown(url, contact, reason);
  await hideRecipe(key, url);
  return Response.json({ ok: true });
}
