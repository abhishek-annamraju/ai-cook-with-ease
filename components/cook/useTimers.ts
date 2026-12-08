"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export interface KitchenTimer {
  id: string;
  label: string;
  stepIdx: number;
  totalMs: number;
  endsAt: number | null; // set while running
  remainingMs: number; // when paused
  done: boolean;
}

export const remaining = (t: KitchenTimer, now: number) => (t.done ? 0 : t.endsAt ? Math.max(0, t.endsAt - now) : t.remainingMs);

export function fmt(ms: number) {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

/** Several kitchen timers at once (dal in the cooker + rice on the side). Uses wall-clock end times, so a sleeping tab stays correct. */
export function useTimers(onDone: (t: KitchenTimer) => void) {
  const [timers, setTimers] = useState<KitchenTimer[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  const anyRunning = timers.some((t) => t.endsAt && !t.done);
  useEffect(() => {
    if (!anyRunning) return;
    const iv = setInterval(() => {
      const n = Date.now();
      setNow(n);
      setTimers((ts) => {
        let changed = false;
        const next = ts.map((t) => {
          if (!t.done && t.endsAt && t.endsAt <= n) {
            changed = true;
            const fin = { ...t, done: true, endsAt: null, remainingMs: 0 };
            setTimeout(() => done.current(fin), 0);
            return fin;
          }
          return t;
        });
        return changed ? next : ts;
      });
    }, 500);
    return () => clearInterval(iv);
  }, [anyRunning]);

  const start = useCallback((label: string, ms: number, stepIdx: number) => {
    const n = Date.now();
    setNow(n);
    setTimers((ts) => [...ts.filter((t) => !t.done), { id: `${n}`, label, stepIdx, totalMs: ms, endsAt: n + ms, remainingMs: ms, done: false }].slice(-4));
  }, []);
  const pause = useCallback((id?: string) => {
    const n = Date.now();
    setTimers((ts) => ts.map((t) => ((id ? t.id === id : true) && t.endsAt ? { ...t, endsAt: null, remainingMs: Math.max(0, t.endsAt - n) } : t)));
  }, []);
  const resume = useCallback((id?: string) => {
    const n = Date.now();
    setNow(n);
    setTimers((ts) => ts.map((t) => ((id ? t.id === id : true) && !t.endsAt && !t.done ? { ...t, endsAt: n + t.remainingMs } : t)));
  }, []);
  /** Adds (or removes) minutes. With no id, changes the timer that ends soonest. */
  const add = useCallback((ms: number, id?: string) => {
    const n = Date.now();
    setNow(n);
    setTimers((ts) => {
      const live = ts.filter((t) => !t.done);
      const target = id ?? [...live].sort((a, b) => remaining(a, n) - remaining(b, n))[0]?.id;
      return ts.map((t) =>
        t.id === target
          ? t.endsAt
            ? { ...t, endsAt: Math.max(n + 1000, t.endsAt + ms), totalMs: Math.max(1000, t.totalMs + ms) }
            : { ...t, remainingMs: Math.max(1000, t.remainingMs + ms), totalMs: Math.max(1000, t.totalMs + ms) }
          : t,
      );
    });
  }, []);
  const dismiss = useCallback((id: string) => setTimers((ts) => ts.filter((t) => t.id !== id)), []);

  return { timers, now, start, pause, resume, add, dismiss };
}
