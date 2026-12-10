import type { Metadata } from "next";
import { DemoStart } from "./DemoStart";

export const metadata: Metadata = { title: "Demo — Cook with nex" };

export default function DemoPage() {
  return <DemoStart />;
}
