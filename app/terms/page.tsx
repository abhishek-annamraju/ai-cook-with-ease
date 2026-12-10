import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms — Grandma's Kitchen" };

const CARDS: Array<[string, string, React.ReactNode]> = [
  ["🙏", "Creators own recipes", "We credit and link back. No credit, no recipe."],
  ["🎬", "No video hosting", "Videos play from YouTube."],
  ["≈", "AI makes mistakes", "Check amounts marked ≈ or ?. Take care with heat and pressure cookers."],
  ["⚕️", "Not medical advice", "Diet labels are best-effort."],
  ["🤝", "Be kind", "Food only. Daily limits keep it fair."],
  ["✋", "Takedowns", <>Creators can <Link className="underline" href="/takedown">remove a recipe</Link> any time.</>],
];

export default function TermsPage() {
  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-5 px-4 py-6 lg:flex lg:h-full lg:flex-col lg:justify-center lg:px-8">
      <h1 className="font-display text-3xl font-bold">Terms <span className="text-base font-normal text-muted">· v0.1 prototype</span></h1>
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
