import type { Metadata } from "next";
import { Settings } from "@/components/settings/Settings";

export const metadata: Metadata = { title: "Settings — Grandma's Kitchen" };

export default function SettingsPage() {
  return <Settings />;
}
