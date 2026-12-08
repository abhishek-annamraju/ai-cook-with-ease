import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms — Grandma's Kitchen" };

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <h1 className="font-display text-3xl font-bold">Terms</h1>
      <p className="text-sm text-muted">Version 0.1 prototype.</p>
      <ul className="list-disc space-y-2 pl-6">
        <li><b>Recipes belong to their creators.</b> We write cooking notes from public videos so you can cook along, always credit the creator and link back. No attribution, no recipe.</li>
        <li><b>We don&rsquo;t host videos.</b> Videos play from YouTube.</li>
        <li><b>AI makes mistakes.</b> Every quantity is labelled with where it came from (creator said / estimate / not stated). Check the video when something looks off, and use your judgement around heat, knives and pressure cookers.</li>
        <li><b>Not medical or allergy advice.</b> Diet labels are best-effort.</li>
        <li><b>Be kind.</b> Don&rsquo;t use the app to import non-food content, abuse the AI, or overload the service. We limit how many recipes one person can import per day to keep costs fair.</li>
        <li>Creators can <Link className="underline" href="/takedown">remove their recipe</Link> at any time.</li>
      </ul>
    </main>
  );
}
