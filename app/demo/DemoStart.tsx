"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { exitDemo, startDemo, useDemo } from "@/lib/client/demo";
import { openTutorial } from "@/components/ui/Tutorial";
import { Dadi } from "@/components/ui/Dadi";

const WHAT = [
  ["📒", "4 sample recipes in your notebook, with ratings and a streak"],
  ["🔗", "Paste any link — it plays the real import, instantly"],
  ["💬", "Ask Dadi, Help!, “Make it my way” give sample answers"],
  ["🧑‍🍳", "Hindi steps for your cook, and a cost dashboard"],
] as const;

/** Entry to demo mode: pre-loads sample data on this device so every screen can be tried without AI or keys. */
export function DemoStart() {
  const router = useRouter();
  const demo = useDemo();
  const begin = (tour: boolean) => {
    startDemo();
    router.push("/");
    if (tour) setTimeout(openTutorial, 300);
  };
  return (
    <div className="mx-auto grid w-full max-w-[1100px] gap-6 px-4 py-6 lg:h-full lg:grid-cols-2 lg:content-center lg:px-8">
      <div className="space-y-3">
        <Dadi mood="playful" size={88} />
        <h1 className="font-display text-4xl font-bold">Try the whole app</h1>
        <p className="text-lg text-muted">Pre-loaded, no sign-up, no AI calls. Your own recipes stay untouched.</p>
      </div>
      <div className="card space-y-4 p-6">
        <ul className="space-y-3">
          {WHAT.map(([icon, text]) => (
            <li key={text} className="flex items-center gap-3">
              <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-soft text-xl">{icon}</span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <div className="grid gap-2 sm:grid-cols-2">
          <button className="btn btn-primary" onClick={() => begin(true)}>▶ Start with the tour</button>
          <button className="btn btn-ghost" onClick={() => begin(false)}>Just explore</button>
        </div>
        {demo && (
          <p className="text-sm">
            Demo is on. <Link href="/library" className="font-semibold underline">Open my recipes</Link> ·{" "}
            <button className="font-semibold underline" onClick={() => exitDemo()}>Exit demo</button>
          </p>
        )}
      </div>
    </div>
  );
}
