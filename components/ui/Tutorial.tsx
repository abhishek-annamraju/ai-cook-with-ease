"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { create } from "zustand";
import { usePrefs } from "@/lib/client/prefs";
import { Dialog } from "./Dialog";
import { Dadi } from "./Dadi";

/** Open the tutorial from anywhere (nav "?" button, home card). */
const useTutorial = create<{ open: boolean; set: (open: boolean) => void }>((set) => ({ open: false, set: (open) => set({ open }) }));
export const openTutorial = () => useTutorial.getState().set(true);

const SLIDES = [
  { art: <Art emoji="🔗" />, title: "Paste a recipe", line: "YouTube, blog, text or a photo." },
  {
    art: (
      <div className="flex flex-wrap justify-center gap-2 text-lg font-bold">
        <span className="q-creator rounded-lg bg-surface px-3 py-1">✓ 1 katori</span>
        <span className="q-estimate rounded-lg bg-surface px-3 py-1">≈ 1–2 tbsp</span>
        <span className="q-unknown rounded-lg bg-surface px-3 py-1">? amount</span>
      </div>
    ),
    title: "Honest amounts",
    line: "✓ said · ≈ guessed · ? not said",
  },
  { art: <Art emoji="🎙️" />, title: "Cook hands-free", line: "Say “agla”, “dobara”, “kitna jeera?”" },
  { art: <Art emoji="🆘" />, title: "Stuck? Ask Dadi", line: "Too salty? Burnt? I'll help." },
  { art: <Art emoji="🧑‍🍳" />, title: "Cook for my cook", line: "Send Hindi steps with pictures." },
];

function Art({ emoji }: { emoji: string }) {
  return (
    <span aria-hidden className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-primary-soft text-5xl">
      {emoji}
    </span>
  );
}

/** A short picture walkthrough. Opens on the first visit and from the "?" button. The last page sets tone + language. */
export function Tutorial() {
  const path = usePathname();
  const open = useTutorial((s) => s.open);
  const setOpen = useTutorial((s) => s.set);
  const { ageBand, language, set } = usePrefs();
  const [i, setI] = useState(0);

  // First visit: open once the saved prefs have loaded (not on the house cook's page or in cook mode).
  useEffect(() => {
    if (path?.startsWith("/helper") || path?.includes("/cook")) return;
    const t = setTimeout(() => {
      if (!usePrefs.getState().onboarded) useTutorial.getState().set(true);
    }, 400);
    return () => clearTimeout(t);
  }, [path]);

  const close = () => {
    set({ onboarded: true });
    setOpen(false);
    setI(0);
  };
  const last = i === SLIDES.length;
  const s = SLIDES[i];

  return (
    <Dialog open={open} onClose={close} title={last ? "About you" : s.title}>
      <div className="space-y-5">
        {last ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Dadi mood="happy" size={56} />
              <p className="text-lg">So I talk to you right.</p>
            </div>
            <fieldset>
              <legend className="mb-2 font-semibold">Your age</legend>
              <div className="flex flex-wrap gap-2">
                {([["young", "Under 35"], ["middle", "35–55"], ["older", "55+"]] as const).map(([id, label]) => (
                  <button key={id} type="button" className="chip" aria-pressed={ageBand === id} onClick={() => set({ ageBand: id })}>{label}</button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 font-semibold">Language</legend>
              <div className="flex flex-wrap gap-2">
                {([["hinglish", "Hinglish"], ["en", "English"], ["hi", "हिंदी"]] as const).map(([id, label]) => (
                  <button key={id} type="button" className="chip" aria-pressed={language === id} onClick={() => set({ language: id })}>{label}</button>
                ))}
              </div>
            </fieldset>
          </div>
        ) : (
          <div className="space-y-4 py-2 text-center">
            {s.art}
            <p className="text-lg">{s.line}</p>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5" aria-label={`Page ${i + 1} of ${SLIDES.length + 1}`} role="img">
            {[...SLIDES, null].map((_, n) => (
              <span key={n} className={`h-2 rounded-full transition-all ${n === i ? "w-6 bg-primary" : "w-2 bg-border"}`} />
            ))}
          </div>
          <div className="flex gap-2">
            {i > 0 ? (
              <button className="btn btn-ghost btn-sm" onClick={() => setI(i - 1)}>Back</button>
            ) : (
              <button className="btn btn-ghost btn-sm" onClick={close}>Skip</button>
            )}
            {last ? (
              <button className="btn btn-primary btn-sm" onClick={close} autoFocus>Let&rsquo;s cook!</button>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => setI(i + 1)} autoFocus>Next</button>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
