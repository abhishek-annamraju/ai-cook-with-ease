import type { Metadata } from "next";
import { Pricing } from "@/components/plans/Pricing";

export const metadata: Metadata = { title: "Plans — Cook with nex" };

export default function PricingPage() {
  return <Pricing />;
}
