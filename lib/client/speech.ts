"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** Text-to-speech in Indian English / Hindi using the device's own voices (free, offline on most phones). */
export function pickVoice(lang: "en" | "hi" | "hinglish"): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices();
  const want = lang === "hi" ? ["hi-IN", "hi"] : ["en-IN", "hi-IN", "en-GB", "en"];
  for (const w of want) {
    const v = voices.find((x) => x.lang.replace("_", "-").toLowerCase().startsWith(w.toLowerCase()));
    if (v) return v;
  }
  return null;
}

export function speechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function speak(text: string, lang: "en" | "hi" | "hinglish", opts: { rate?: number; onEnd?: () => void } = {}) {
  if (!speechSupported()) return opts.onEnd?.();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[⟦⟧*_#]/g, ""));
  const v = pickVoice(lang);
  if (v) u.voice = v;
  u.lang = v?.lang ?? (lang === "hi" ? "hi-IN" : "en-IN");
  u.rate = opts.rate ?? 0.95;
  u.onend = () => opts.onEnd?.();
  u.onerror = () => opts.onEnd?.();
  speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (speechSupported()) speechSynthesis.cancel();
}

/* ---------- speech recognition (Chrome/Edge/Safari; not Firefox) ---------- */

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function Recognition(): (new () => RecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const recognitionSupported = () => Recognition() !== null;

/**
 * Hands-free listening. Audio goes to the browser's speech service only; we never record or store it.
 * Pauses itself while we are speaking so Dadi doesn't hear herself.
 */
export function useListener(opts: { enabled: boolean; paused: boolean; lang: "en" | "hi" | "hinglish"; onPhrase: (text: string) => void }) {
  const { enabled, paused, lang } = opts;
  const onPhrase = useRef(opts.onPhrase);
  useEffect(() => {
    onPhrase.current = opts.onPhrase;
  });
  const [state, setState] = useState<"off" | "listening" | "denied" | "unsupported">("off");
  const [heard, setHeard] = useState("");
  const rec = useRef<RecognitionLike | null>(null);

  useEffect(() => {
    const R = Recognition();
    if (!enabled || paused || !R) return;
    let stopped = false;
    const r = new R();
    rec.current = r;
    r.lang = lang === "hi" ? "hi-IN" : "en-IN";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (!e.results[i].isFinal) continue;
        const t = e.results[i][0].transcript.trim();
        if (t) {
          setHeard(t);
          onPhrase.current(t);
        }
      }
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        stopped = true;
        setState("denied");
      }
    };
    r.onend = () => {
      if (stopped) return;
      // Chrome ends continuous sessions after a silence; restart while enabled.
      setTimeout(() => {
        if (!stopped) {
          try {
            r.start();
          } catch {
            /* already started */
          }
        }
      }, 300);
    };
    try {
      r.start();
      setTimeout(() => !stopped && setState("listening"), 0);
    } catch {
      /* ignore */
    }
    return () => {
      stopped = true;
      r.onend = null;
      r.abort();
      rec.current = null;
      setTimeout(() => setState((s) => (s === "denied" ? s : "off")), 0);
    };
  }, [enabled, paused, lang]);

  const supported = useCallback(() => recognitionSupported(), []);
  return { state: Recognition() ? state : ("unsupported" as const), heard, supported };
}

/** A short kitchen-timer chime, made with WebAudio (no audio file). */
export function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.35, 0.7].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = [880, 660, 880][i];
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.32);
    });
    setTimeout(() => ctx.close(), 1500);
    navigator.vibrate?.([300, 150, 300]);
  } catch {
    /* no audio */
  }
}
