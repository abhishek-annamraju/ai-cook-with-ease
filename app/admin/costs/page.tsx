import type { Metadata } from "next";
import { CostDashboard } from "@/components/admin/CostDashboard";

export const metadata: Metadata = { title: "Admin — Cook with nex", robots: { index: false } };

export default function CostsPage() {
  return <CostDashboard />;
}
