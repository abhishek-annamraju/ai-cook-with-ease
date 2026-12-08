import { redirect } from "next/navigation";

/** PWA share target: another app shares a link → we open it on the home page. */
export default async function Share({ searchParams }: PageProps<"/share">) {
  const sp = await searchParams;
  const pick = [sp.url, sp.text, sp.title].map((v) => (typeof v === "string" ? v : "")).join(" ");
  const url = pick.match(/https?:\/\/\S+/)?.[0] ?? "";
  redirect(url ? `/?url=${encodeURIComponent(url)}` : "/");
}
