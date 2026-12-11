import type { Metadata } from "next";
import { TestTab } from "@/components/eval/TestTab";

export const metadata: Metadata = { title: "Test — Cook with nex", robots: { index: false, follow: false } };

/** Admin-only evaluation tab (linked from /admin, never from the public navigation). */
export default function TestPage() {
  return <TestTab />;
}
