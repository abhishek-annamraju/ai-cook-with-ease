import type { Metadata } from "next";
import { CostDashboard } from "@/components/admin/CostDashboard";

export const metadata: Metadata = { title: "Costs — Cook with nex", robots: { index: false } };

export default function CostsPage() {
  return <CostDashboard />;
}
