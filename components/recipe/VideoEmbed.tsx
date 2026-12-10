"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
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
