import type { Metadata } from "next";
import { DemoStart } from "./DemoStart";

export const metadata: Metadata = { title: "Demo — Grandma's Kitchen" };

export default function DemoPage() {
  return <DemoStart />;
}
