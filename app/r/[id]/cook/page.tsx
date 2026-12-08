import type { Metadata } from "next";
import { CookMode } from "@/components/cook/CookMode";
import { getRecipe } from "@/lib/server/store";

export async function generateMetadata({ params }: PageProps<"/r/[id]/cook">): Promise<Metadata> {
  const { id } = await params;
  const r = await getRecipe(id).catch(() => null);
  return { title: r ? `Cooking ${r.title} — Grandma's Kitchen` : "Cook mode — Grandma's Kitchen", robots: { index: false } };
}

export default async function CookPage({ params }: PageProps<"/r/[id]/cook">) {
  const { id } = await params;
  const recipe = await getRecipe(id).catch(() => null);
  return <CookMode id={id} initial={recipe} />;
}
