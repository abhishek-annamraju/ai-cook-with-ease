import type { Metadata } from "next";
import { Library } from "@/components/library/Library";

export const metadata: Metadata = { title: "My recipes — Grandma's Kitchen" };

export default function LibraryPage() {
  return <Library />;
}
