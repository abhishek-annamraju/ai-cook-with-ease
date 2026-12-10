import type { Metadata } from "next";
import { TakedownForm } from "./TakedownForm";

export const metadata: Metadata = { title: "Creator takedown — Grandma's Kitchen" };

export default function TakedownPage() {
  return (
    <div className="mx-auto grid w-full max-w-[1100px] gap-6 px-4 py-6 lg:h-full lg:grid-cols-2 lg:content-center lg:px-8">
      <div className="space-y-3">
        <h1 className="font-display text-3xl font-bold">Creators: remove your recipe</h1>
        <ul className="space-y-2 text-lg">
          <li>🎬 We never copy your video. It plays from YouTube.</li>
          <li>🙏 Your name and link are always shown.</li>
          <li>⚡ Ask, and we hide it at once.</li>
        </ul>
      </div>
      <TakedownForm />
    </div>
  );
}
