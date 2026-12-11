"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import clsx from "clsx";
import { youtubeEmbed, youtubeThumb } from "@/lib/youtube";

export interface VideoHandle {
  playAt: (sec: number | null | undefined) => void;
}

/** Privacy-friendly YouTube embed (youtube-nocookie) that loads only when tapped. We never host video. */
export const VideoEmbed = forwardRef<VideoHandle, { videoId: string; title: string; thumbnailUrl?: string | null }>(function VideoEmbed({ videoId, title, thumbnailUrl }, ref) {
  const [start, setStart] = useState<number | null | undefined>(undefined);
  const [key, setKey] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    playAt(sec) {
      setStart(sec ?? 0);
      setKey((k) => k + 1);
      box.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    },
  }));
  return (
    <div ref={box} className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black">
      {start === undefined ? (
        <button type="button" className="group absolute inset-0 h-full w-full" onClick={() => setStart(0)} aria-label={`Play the original video: ${title}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumbnailUrl ?? youtubeThumb(videoId)} alt="" className="h-full w-full object-cover opacity-90 group-hover:opacity-100" loading="lazy" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-primary text-3xl text-white shadow-lg" aria-hidden>▶</span>
          </span>
        </button>
      ) : (
        <iframe key={key} src={youtubeEmbed(videoId, start)} title={title} className="absolute inset-0 h-full w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      )}
    </div>
  );
});

/** The video, already playing from a given second (for "show me this moment"). */
export function VideoAt({ videoId, title, start }: { videoId: string; title: string; start: number }) {
  const ref = useRef<VideoHandle>(null);
  useEffect(() => {
    ref.current?.playAt(start);
  }, [start]);
  return <VideoEmbed ref={ref} videoId={videoId} title={title} />;
}

/**
 * One step's part of the creator's video, played right on the cook screen (YouTube's own player, start → end;
 * nothing is downloaded or re-hosted). Started by voice it plays muted (browsers block sound without a tap).
 * Laptops: in the empty space under the step, sized to what's left of the screen (cook mode never scrolls).
 * Phones: floats above Back / Next like picture-in-picture.
 */
export function StepClip({ videoId, title, range, muted, onClose, label }: { videoId: string; title: string; range: { start: number; end: number }; muted: boolean; onClose: () => void; label: string }) {
  const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
  const box = useRef<HTMLElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [float, setFloat] = useState(false); // not enough room under a long step: float bottom-right instead
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      if (window.matchMedia("(max-width: 1023px)").matches) return setWidth(null); // phone: floating, full width
      // The nearest area that clips (the cook screen): the video gets whatever height is left below the step.
      let p = el.parentElement;
      while (p && !/(auto|hidden|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
      const bottom = p ? p.getBoundingClientRect().bottom - parseFloat(getComputedStyle(p).paddingBottom || "0") : window.innerHeight;
      const video = el.firstElementChild as HTMLElement | null;
      const chrome = Math.max(48, el.getBoundingClientRect().height - (video?.getBoundingClientRect().height ?? 0)); // caption + padding
      // Where it would start in place: just under whatever comes before it (works while floating too).
      const prev = el.previousElementSibling;
      const top = prev ? prev.getBoundingClientRect().bottom + 12 : el.getBoundingClientRect().top;
      const room = bottom - top - chrome - 4;
      const col = el.parentElement?.clientWidth ?? 640;
      if (room < 130) {
        setFloat(true);
        setWidth(360);
      } else {
        setFloat(false);
        setWidth(Math.min(col - 16, (room * 16) / 9));
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, []);
  return (
    <section
      ref={box}
      className={clsx("card w-fit max-w-full overflow-hidden p-2 max-lg:fixed max-lg:inset-x-2 max-lg:bottom-[5.5rem] max-lg:z-30 max-lg:w-auto max-lg:shadow-xl", float && "lg:fixed lg:bottom-24 lg:right-6 lg:z-30 lg:shadow-xl")}
      aria-label={`${label} in the video`}
    >
      <div className="relative aspect-video max-w-full overflow-hidden rounded-xl bg-black" style={{ width: width ?? "100%" }}>
        <iframe src={youtubeEmbed(videoId, range.start, { endSec: range.end, muted })} title={`${title}: ${label}`} className="absolute inset-0 h-full w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      </div>
      <div className="mt-1.5 flex items-center gap-2 px-1 text-sm text-muted">
        <p className="min-w-0 flex-1 truncate">
          {label} · {mmss(range.start)}–{mmss(range.end)} in the video
          {muted ? " · muted, tap the video for sound" : ""}
        </p>
        <button type="button" className="btn btn-ghost btn-sm !min-h-[32px]" onClick={onClose} aria-label="Close the video">
          ✕
        </button>
      </div>
    </section>
  );
}
