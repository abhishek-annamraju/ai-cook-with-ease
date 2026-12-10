import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy — Grandma's Kitchen" };

const CARDS: Array<[string, string, React.ReactNode]> = [
  ["📱", "On your phone only", <>Saved recipes, notes, photos, progress and settings. No accounts. <Link className="underline" href="/settings">Download or delete</Link> any time.</>],
  ["🔗", "Sent to us", "Links, text and photos you import. Recipes are shared by link; nothing about you. Phone numbers and emails are removed. Your IP is used briefly for limits, never stored."],
  ["💬", "Questions to Dadi", "Answered by an AI, then forgotten. We only count words for cost."],
  ["🎙️", "Your voice", "Heard by your browser's speech service. We never get or keep audio."],
  ["🤖", "Who processes", "AI providers (Anthropic, OpenAI; Gemini, OpenRouter optional). Videos play from YouTube when you tap."],
  ["⚕️", "Not medical advice", "Diet and allergy labels are automatic and can be wrong."],
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-4 py-6 lg:flex lg:h-full lg:flex-col lg:justify-center lg:px-8">
      <h1 className="font-display text-3xl font-bold">Privacy <span className="text-base font-normal text-muted">· v0.1 prototype</span></h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map(([icon, title, body]) => (
          <li key={title} className="card p-4">
            <p className="font-bold"><span aria-hidden>{icon} </span>{title}</p>
            <p className="mt-1 text-muted">{body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
