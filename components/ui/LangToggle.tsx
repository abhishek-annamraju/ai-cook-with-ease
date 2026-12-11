"use client";
import clsx from "clsx";
import { usePrefs } from "@/lib/client/prefs";
import { stopSpeaking } from "@/lib/client/speech";

/**
 * English ⇄ Hinglish, one tap from anywhere: what's on screen and what nex says (names, amounts, units).
 * English: English names, cups and spoons. Hinglish: the creator's words, katori and chammach.
 * (Hindi, in Devanagari, stays in Settings.)
 */
export function LangToggle({ className }: { className?: string }) {
  const p = usePrefs();
  const english = p.language !== "hinglish" && p.language !== "hi";
  const set = (en: boolean) => {
    if (en === english) return;
    stopSpeaking();
    p.set(en ? { language: "en", measure: p.measure === "indian" ? "us" : p.measure } : { language: "hinglish", measure: "indian" });
  };
  return (
    <div role="group" aria-label="Language" className={clsx("flex rounded-full border border-border bg-surface p-0.5 text-sm font-semibold", className)}>
      {[
        [true, "English"],
        [false, "Hinglish"],
      ].map(([en, label]) => (
        <button
          key={label as string}
          type="button"
          aria-pressed={english === en}
          onClick={() => set(en as boolean)}
          className={clsx("min-h-[32px] rounded-full px-2 sm:px-3", english === en ? "bg-foreground text-surface" : "text-muted hover:text-foreground")}
          aria-label={label as string}
        >
          {/* Small phones: "EN" / "HI" so the top bar fits with Listen, Hands-free and Plans. */}
          <span className="max-sm:hidden">{label as string}</span>
          <span className="sm:hidden" aria-hidden>{en ? "EN" : "HI"}</span>
        </button>
      ))}
    </div>
  );
}
