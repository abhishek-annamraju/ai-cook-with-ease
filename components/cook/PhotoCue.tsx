import clsx from "clsx";
import type { PhotoCue } from "@/lib/cueMatch";

/** A photo of what the pan, dough or dish should look like (lib/cueMatch picks it). Small, lazy-loaded, captioned. */
export function PhotoCueImg({ cue, width = 132, caption = true, className }: { cue: PhotoCue; width?: number; caption?: boolean; className?: string }) {
  const alt = cue.note ? `${cue.label} — ${cue.note}` : cue.label;
  return (
    <figure className={clsx("flex flex-col items-center gap-1", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={cue.src}
        src={cue.src}
        alt={caption ? "" : alt}
        aria-hidden={caption ? true : undefined}
        loading="lazy"
        decoding="async"
        draggable={false}
        width={width}
        height={Math.round(width * 0.72)}
        className="nex-pop select-none rounded-xl object-cover shadow-sm"
        style={{ width, height: Math.round(width * 0.72) }}
      />
      {caption && (
        <figcaption className="max-w-[16rem] text-center text-sm font-semibold leading-tight text-muted">
          {cue.label}
          {cue.note && <span className="block font-normal">{cue.note}</span>}
        </figcaption>
      )}
    </figure>
  );
}
