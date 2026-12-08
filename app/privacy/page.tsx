import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy — Grandma's Kitchen" };

export default function PrivacyPage() {
  return (
    <main className="prose-gk mx-auto max-w-2xl space-y-4 px-4 py-6">
      <h1 className="font-display text-3xl font-bold">Privacy, in plain words</h1>
      <p className="text-sm text-muted">Version 0.1 · This is a prototype, not a finished product.</p>
      <h2 className="font-display text-xl font-bold">What stays on your phone</h2>
      <p>Your saved recipes, notes, ratings, cooking progress, dish photos and settings are stored only in this browser. We have no accounts yet, so we can&rsquo;t see them. You can download or delete them any time in <Link className="underline" href="/settings">Settings</Link>.</p>
      <h2 className="font-display text-xl font-bold">What goes to our server</h2>
      <ul className="list-disc space-y-1 pl-6">
        <li><b>Links and text you import.</b> The recipe we make from a public video is shared with anyone who imports the same link — it holds the creator&rsquo;s recipe, never anything about you. Pasted text and photos are processed and cached the same way; we strip phone numbers and emails first.</li>
        <li><b>Questions you ask Dadi.</b> Sent to an AI provider to get an answer, then forgotten. We don&rsquo;t keep chat history. We log only the number of words used (to track cost).</li>
        <li><b>Corrections and feedback</b> you choose to send.</li>
        <li><b>Your IP address</b>, briefly, in memory, to stop abuse (rate limits). Not stored.</li>
      </ul>
      <h2 className="font-display text-xl font-bold">Your voice</h2>
      <p>Hands-free mode uses your browser&rsquo;s built-in speech recognition. Your browser (for example Chrome or Safari) may send audio to its maker to turn it into words. We never receive, record or store audio. Reading aloud uses your phone&rsquo;s own voice.</p>
      <h2 className="font-display text-xl font-bold">Who processes data</h2>
      <p>AI providers (Anthropic, OpenAI, and optionally Google Gemini or OpenRouter) process the recipe text or video link to write the recipe. Videos are played from YouTube (privacy-enhanced mode) only when you tap play. We never download or re-host videos.</p>
      <h2 className="font-display text-xl font-bold">Not medical advice</h2>
      <p>Diet labels (veg, Jain, vrat, allergens) are worked out from the ingredient list and can be wrong. Always check if you have an allergy or medical diet.</p>
    </main>
  );
}
