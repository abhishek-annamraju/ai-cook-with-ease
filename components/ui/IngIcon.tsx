"use client";
import { iconFor, iconSrc } from "@/lib/ingredientIcon";
import type { Ingredient } from "@/lib/types";

/** The ingredient's photo icon on a small white tile (photos are on white). Decorative: the name is always next to it. */
export function IngIcon({ ing, size = 36, className = "" }: { ing: Pick<Ingredient, "name" | "nameEn" | "canonical" | "group">; size?: number; className?: string }) {
  const { slug } = iconFor(ing);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static icons; next/image adds nothing here
    <img src={iconSrc(slug)} alt="" aria-hidden width={size} height={size} loading="lazy" decoding="async" className={`shrink-0 rounded-lg bg-white object-contain p-0.5 ${className}`} style={{ width: size, height: size }} />
  );
}
