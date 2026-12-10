import clsx from "clsx";

export type DadiMood = "happy" | "proud" | "concerned" | "thinking" | "playful" | "listening";

/** Dadi: an original, simple SVG grandmother. Mood changes brows, eyes and mouth. Decorative unless labelled. */
export function Dadi({ mood = "happy", size = 72, className, label }: { mood?: DadiMood; size?: number; className?: string; label?: string }) {
  const mouth = {
    happy: "M41 66 Q50 74 59 66",
    proud: "M39 64 Q50 77 61 64",
    concerned: "M42 70 Q50 64 58 70",
    thinking: "M43 68 L57 66",
    playful: "M40 65 Q50 76 60 65 Q55 69 50 69",
    listening: "M45 67 Q50 70 55 67",
  }[mood];
  const brows = {
    happy: ["M32 42 Q37 39 42 42", "M58 42 Q63 39 68 42"],
    proud: ["M32 41 Q37 37 42 41", "M58 41 Q63 37 68 41"],
    concerned: ["M32 40 Q37 43 42 42", "M58 42 Q63 43 68 40"],
    thinking: ["M32 41 Q37 39 42 41", "M58 39 Q63 36 68 40"],
    playful: ["M32 40 Q37 37 42 41", "M58 42 Q63 40 68 42"],
    listening: ["M32 41 Q37 38 42 41", "M58 41 Q63 38 68 41"],
  }[mood];
  const wink = mood === "playful";
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={clsx("shrink-0", className)} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="50" cy="50" r="49" fill="#fcefd8" />
      {/* hair + bun */}
      <circle cx="50" cy="16" r="10" fill="#c9c3bb" />
      <path d="M20 50 Q18 18 50 18 Q82 18 80 50 Q76 30 50 28 Q24 30 20 50Z" fill="#d8d2ca" />
      {/* face */}
      <ellipse cx="50" cy="54" rx="27" ry="29" fill="#c98b5b" />
      <path d="M26 46 Q30 30 50 30 Q70 30 74 46 Q66 36 50 36 Q34 36 26 46Z" fill="#d8d2ca" />
      {/* bindi */}
      <circle cx="50" cy="38" r="2.6" fill="#b42318" />
      {/* glasses */}
      <g fill="none" stroke="#40291e" strokeWidth="1.8">
        <circle cx="38" cy="50" r="7.5" />
        <circle cx="62" cy="50" r="7.5" />
        <path d="M45.5 50 H54.5" />
      </g>
      {/* eyes */}
      <circle cx="38" cy="50.5" r="2" fill="#40291e" />
      {wink ? <path d="M59 51 Q62 48 65 51" stroke="#40291e" strokeWidth="1.8" fill="none" /> : <circle cx="62" cy="50.5" r="2" fill="#40291e" />}
      <g stroke="#6b4a33" strokeWidth="1.8" fill="none" strokeLinecap="round">
        <path d={brows[0]} />
        <path d={brows[1]} />
      </g>
      {/* cheeks */}
      <circle cx="33" cy="62" r="3.5" fill="#e3875f" opacity="0.5" />
      <circle cx="67" cy="62" r="3.5" fill="#e3875f" opacity="0.5" />
      <path d={mouth} stroke="#7a2e1b" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {/* saree border */}
      <path d="M14 92 Q50 74 86 92 L86 100 L14 100Z" fill="#b94e2d" />
      <path d="M16 91 Q50 75 84 91" stroke="#d5a044" strokeWidth="3" fill="none" />
    </svg>
  );
}

/** A speech bubble from Dadi. Text is real text (captions for all spoken output). */
export function DadiSays({ children, mood = "happy", size = 56, className }: { children: React.ReactNode; mood?: DadiMood; size?: number; className?: string }) {
  return (
    <div className={clsx("flex items-start gap-3", className)}>
      <Dadi mood={mood} size={size} />
      <div className="relative rounded-2xl rounded-tl-sm border border-border bg-surface px-4 py-3 text-[1.02rem] leading-snug shadow-sm">{children}</div>
    </div>
  );
}
