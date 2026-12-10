import type { Metadata } from "next";
import { PrepStage } from "@/components/recipe/PrepStage";
import { getRecipe } from "@/lib/server/store";

export async function generateMetadata({ params }: PageProps<"/r/[id]/prep">): Promise<Metadata> {
  const { id } = await params;
  const r = await getRecipe(id).catch(() => null);
  return { title: r ? `Get ready · ${r.title} — Grandma's Kitchen` : "Get ready — Grandma's Kitchen", robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/r/[id]/prep">) {
  const { id } = await params;
  const recipe = await getRecipe(id).catch(() => null);
  return <PrepStage id={id} initial={recipe} />;
}
