import clsx from "clsx";
import { nexSrc, type NexMood } from "@/lib/nex";

export type { NexMood };

/**
 * nex, the cooking companion. `mood` picks the pose; `seed` varies it (e.g. the step number) so nex
 * feels alive without flickering. A new pose pops in gently (off under reduced motion). Decorative unless labelled.
 */
export function Nex({ mood = "happy", size = 72, seed, className, label, round }: { mood?: NexMood; size?: number; seed?: string | number; className?: string; label?: string; round?: boolean }) {
  const src = nexSrc(mood, seed);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={src}
      src={src}
      width={size}
      height={size}
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      draggable={false}
      className={clsx("nex-pop shrink-0 select-none object-cover shadow-sm", round ? "rounded-full" : "rounded-[22%]", className)}
      style={{ width: size, height: size }}
    />
  );
}

/** nex with a speech bubble. */
export function NexSays({ children, mood = "happy", size = 56, seed, className }: { children: React.ReactNode; mood?: NexMood; size?: number; seed?: string | number; className?: string }) {
  return (
    <div className={clsx("flex items-start gap-3", className)}>
      <Nex mood={mood} size={size} seed={seed} />
      <div className="relative rounded-2xl rounded-tl-sm border border-border bg-surface px-4 py-3 text-[1.02rem] leading-snug shadow-sm">{children}</div>
    </div>
  );
}
