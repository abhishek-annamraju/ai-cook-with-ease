"use client";
import { useEffect } from "react";
import clsx from "clsx";
import { chooseMic, clearMicNote, refreshMics, useMics } from "@/lib/client/mic";

/**
 * Which mic nex listens with. A connected headset is picked automatically (and announced); the cook can
 * choose any mic here. Opening the list asks for mic access once, so the names are readable.
 */
export function MicPicker({ className, compact = false }: { className?: string; compact?: boolean }) {
  const s = useMics();
  useEffect(() => {
    if (!s.note) return;
    const t = setTimeout(clearMicNote, 6000);
    return () => clearTimeout(t);
  }, [s.note]);
  if (s.mics.length === 0 && compact) return null;
  return (
    <div className={clsx("flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs", className)}>
      <label className="flex items-center gap-1">
        <span aria-hidden>🎙️</span>
        <span className={compact ? "sr-only" : "font-semibold"}>Microphone</span>
        <select
          className="!min-h-[28px] max-w-[14rem] truncate rounded-lg border border-border bg-surface !py-0 px-1.5 text-xs"
          value={s.chosen ?? ""}
          onFocus={() => void refreshMics(true)}
          onChange={(e) => chooseMic(e.target.value)}
          aria-label="Microphone"
        >
          <option value="">Computer default</option>
          {s.mics.map((m) => (
            <option key={m.id} value={m.id}>
              {m.headset ? "🎧 " : ""}
              {m.label}
            </option>
          ))}
        </select>
      </label>
      {s.note && <span className="font-semibold text-leaf" role="status">{s.note}</span>}
    </div>
  );
}
