import type { Metadata } from "next";
import { TakedownForm } from "./TakedownForm";

export const metadata: Metadata = { title: "Creator takedown — Grandma's Kitchen" };

export default function TakedownPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <h1 className="font-display text-3xl font-bold">For creators: remove your recipe</h1>
      <p>
        Grandma&rsquo;s Kitchen turns a cooking video into step-by-step notes so people can cook along. We never copy or re-host your video — we play it from
        YouTube, always show your name, and link back to you.
      </p>
      <p>If you&rsquo;d rather your recipe wasn&rsquo;t here, tell us the link. We hide it <b>immediately</b> and stop anyone from importing it again.</p>
      <TakedownForm />
    </main>
  );
}
