import type { Metadata } from "next";
import { CostDashboard } from "@/components/admin/CostDashboard";

export const metadata: Metadata = { title: "Costs — Grandma's Kitchen", robots: { index: false } };

export default function CostsPage() {
  return <CostDashboard />;
}
