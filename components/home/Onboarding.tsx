"use client";
import { useEffect, useState } from "react";
import { usePrefs } from "@/lib/client/prefs";
import { Dialog } from "@/components/ui/Dialog";
import { Dadi } from "@/components/ui/Dadi";

const STEPS = [
  { mood: "happy" as const, title: "Namaste! I'm Dadi.", body: "Paste any recipe video. I'll write down the recipe — and I'll always tell you which amounts the cook said and which ones I guessed." },
  { mood: "proud" as const, title: "Cook with your hands full", body: "In cook mode I show one step at a time in big letters, keep the screen awake, run the timers, and listen for “next”, “agla”, “repeat”, “kitna?”." },
  { mood: "playful" as const, title: "Made a mistake? Don't panic.", body: "Tap “Help, I made a mistake” — too salty, burnt, too watery — and I'll tell you how to fix it." },
];

/** First-visit walkthrough: who Dadi is to you (relationship by age band), language, and three coach marks. */
export function Onboarding() {
  const { onboarded, ageBand, language, set } = usePrefs();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setOpen(!usePrefs.getState().onboarded), 300);
    return () => clearTimeout(t);
  }, []);
  if (onboarded && !open) return null;
  const finish = () => {
    set({ onboarded: true });
    setOpen(false);
  };
  const s = STEPS[step];
  return (
    <Dialog open={open} onClose={finish} title={step < STEPS.length ? s.title : "Tell me about you"}>
      {step < STEPS.length ? (
        <div>
          <div className="flex items-start gap-3">
            <Dadi mood={s.mood} size={72} />
            <p className="text-lg leading-snug">{s.body}</p>
          </div>
          <div className="mt-5 flex items-center justify-between">
            <p className="text-sm text-muted" aria-live="polite">{step + 1} of {STEPS.length + 1}</p>
            <div className="flex gap-2">
              <button className="btn btn-ghost btn-sm" onClick={finish}>Skip</button>
              <button className="btn btn-primary btn-sm" onClick={() => setStep(step + 1)} autoFocus>Next</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <fieldset>
            <legend className="mb-2 font-semibold">How old are you? (So I know how to talk to you.)</legend>
            <div className="grid gap-2">
              {([
                ["young", "Under 35", "I'll be your Dadi 👵"],
                ["middle", "35 – 55", "I'll fuss over you like your mother"],
                ["older", "Over 55", "We'll cook like old friends"],
              ] as const).map(([id, label, note]) => (
                <label key={id} className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 has-[:checked]:border-foreground has-[:checked]:bg-surface-2">
                  <input type="radio" name="age" className="!min-h-0 !w-5 h-5" checked={ageBand === id} onChange={() => set({ ageBand: id })} />
                  <span><b>{label}</b> <span className="text-muted">— {note}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 font-semibold">How should I talk?</legend>
            <div className="flex flex-wrap gap-2">
              {([
                ["hinglish", "Hinglish"],
                ["en", "English"],
                ["hi", "हिंदी"],
              ] as const).map(([id, label]) => (
                <button key={id} type="button" className="chip" aria-pressed={language === id} onClick={() => set({ language: id })}>{label}</button>
              ))}
            </div>
          </fieldset>
          <button className="btn btn-primary w-full" onClick={finish}>Let&rsquo;s cook!</button>
        </div>
      )}
    </Dialog>
  );
}
