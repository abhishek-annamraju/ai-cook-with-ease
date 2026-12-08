import { getRecipe } from "@/lib/server/store";

export async function GET(_req: Request, ctx: RouteContext<"/api/recipe/[id]">) {
  const { id } = await ctx.params;
  if (!/^[a-z]{1,2}_[A-Za-z0-9_-]{6,40}$/.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const recipe = await getRecipe(id);
  if (!recipe) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ recipe }, { headers: { "Cache-Control": "public, max-age=60" } });
}
