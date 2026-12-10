import type { Metadata } from "next";
import { Library } from "@/components/library/Library";

export const metadata: Metadata = { title: "My recipes — Cook with nex" };

export default function LibraryPage() {
  return <Library />;
}
