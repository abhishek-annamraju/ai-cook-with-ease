import type { Metadata } from "next";
import { RevenueDashboard } from "@/components/admin/RevenueDashboard";

export const metadata: Metadata = { title: "Revenue (demo) — Cook with nex", robots: { index: false, follow: false } };

/** Hidden: not linked from anywhere in the app. Illustrative numbers for the PM walkthrough. */
export default function RevenuePage() {
  return <RevenueDashboard />;
}
