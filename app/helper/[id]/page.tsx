import type { Metadata } from "next";
import { HelperView } from "@/components/helper/HelperView";
import { getRecipe } from "@/lib/server/store";

export async function generateMetadata({ params }: PageProps<"/helper/[id]">): Promise<Metadata> {
  const { id } = await params;
  const r = await getRecipe(id).catch(() => null);
  return { title: r ? `${r.title} — for the cook` : "Recipe for the cook", robots: { index: false } };
}

export default async function HelperPage({ params }: PageProps<"/helper/[id]">) {
  const { id } = await params;
  const recipe = await getRecipe(id).catch(() => null);
  return <HelperView id={id} initial={recipe} />;
}
