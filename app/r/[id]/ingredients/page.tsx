import type { Metadata } from "next";
import { IngredientsStage } from "@/components/recipe/IngredientsStage";
import { getRecipe } from "@/lib/server/store";

export async function generateMetadata({ params }: PageProps<"/r/[id]/ingredients">): Promise<Metadata> {
  const { id } = await params;
  const r = await getRecipe(id).catch(() => null);
  return { title: r ? `Ingredients · ${r.title} — Grandma's Kitchen` : "Ingredients — Grandma's Kitchen", robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/r/[id]/ingredients">) {
  const { id } = await params;
  const recipe = await getRecipe(id).catch(() => null);
  return <IngredientsStage id={id} initial={recipe} />;
}
