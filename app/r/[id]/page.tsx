import type { Metadata } from "next";
import { RecipeOverview } from "@/components/recipe/Overview";
import { getRecipe } from "@/lib/server/store";

export async function generateMetadata({ params }: PageProps<"/r/[id]">): Promise<Metadata> {
  const { id } = await params;
  const r = await getRecipe(id).catch(() => null);
  if (!r) return { title: "Recipe — Grandma's Kitchen" };
  return {
    title: `${r.title} by ${r.creator.name} — Grandma's Kitchen`,
    description: `Cook ${r.title} step by step, hands-free. Original by ${r.creator.name}.`,
    openGraph: r.thumbnailUrl ? { images: [r.thumbnailUrl] } : undefined,
  };
}

export default async function RecipePage({ params }: PageProps<"/r/[id]">) {
  const { id } = await params;
  const recipe = await getRecipe(id).catch(() => null);
  return <RecipeOverview id={id} initial={recipe} />;
}
