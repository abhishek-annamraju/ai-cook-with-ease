"use client";
import { useCloudListener, cloudHearingSupported } from "./cloudListen";
import { nextListenLang, type ListenLang } from "@/lib/listenLang";
import { hindiShare } from "@/lib/recipe/english";
import { speakable, speechChunks } from "@/lib/speakText";
import { useMics } from "./mic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Text-to-speech in Indian English / Hindi using the device's own voices (free, offline on most phones).
 * Voices built into the device are preferred: Chrome's online voices stream from Google and can come in breaks.
 */
export function pickVoice(lang: "en" | "hi" | "hinglish"): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices();
  const want = lang === "hi" ? ["hi-IN", "hi"] : ["en-IN", "en-GB", "en-US", "en", "hi-IN"];
  for (const local of [true, false]) {
    for (const w of want) {
      const v = voices.find((x) => x.localService === local && x.lang.replace("_", "-").toLowerCase().startsWith(w.toLowerCase()));
      if (v) return v;
    }
  }
  return null;
}

export function speechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

let spoken: { text: string; at: number } | null = null;
/** What nex said last and when it finished: the voice orchestrator ignores the mic hearing it back. */
export const lastSpoken = () => spoken;

let speakToken = 0;
let keepAlive: ReturnType<typeof setInterval> | null = null;
/** The current speech's "finished" callback: a cancel still calls it, so the mic un-pauses. */
let pendingEnd: (() => void) | null = null;
const endPending = () => {
  const f = pendingEnd;
  pendingEnd = null;
  f?.();
};

/**
 * Says `text` smoothly: amounts read as words ("half a teaspoon"), split into sentence-sized pieces played one
 * after another (Chrome cuts off or stutters on long utterances), with a keep-alive so Chrome doesn't pause a
 * long answer half-way. A newer speak() or stopSpeaking() cancels the rest.
 */
export function speak(text: string, lang: "en" | "hi" | "hinglish", opts: { rate?: number; onEnd?: () => void } = {}) {
  spoken = { text, at: Date.now() };
  if (!speechSupported()) return opts.onEnd?.();
  const token = ++speakToken;
  speechSynthesis.cancel();
  endPending();
  if (keepAlive) clearInterval(keepAlive);
  const parts = speechChunks(speakable(text, lang));
  const v = pickVoice(lang);
  const done = () => {
    if (token !== speakToken) return;
    if (keepAlive) clearInterval(keepAlive);
    keepAlive = null;
    spoken = { text, at: Date.now() };
    endPending();
  };
  pendingEnd = () => opts.onEnd?.();
  if (!parts.length) return done();
  const say = (i: number) => {
    if (token !== speakToken) return;
    const u = new SpeechSynthesisUtterance(parts[i]);
    if (v) u.voice = v;
    u.lang = v?.lang ?? (lang === "hi" ? "hi-IN" : "en-IN");
    u.rate = opts.rate ?? 0.95;
    u.onend = () => (i + 1 < parts.length ? say(i + 1) : done());
    u.onerror = (e) => {
      if ((e as SpeechSynthesisErrorEvent).error === "interrupted" || (e as SpeechSynthesisErrorEvent).error === "canceled") return;
      if (i + 1 < parts.length) say(i + 1);
      else done();
    };
    speechSynthesis.speak(u);
  };
  say(0);
  // Chrome stops speaking after ~15 s on some voices unless nudged.
  keepAlive = setInterval(() => {
    if (!speechSynthesis.speaking) return;
    speechSynthesis.pause();
    speechSynthesis.resume();
  }, 10_000);
}

export function stopSpeaking() {
  speakToken++;
  if (keepAlive) clearInterval(keepAlive);
  keepAlive = null;
  if (speechSupported()) speechSynthesis.cancel();
  endPending();
}

/* ---------- speech recognition (Chrome/Edge/Safari; not Firefox) ---------- */

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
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

const subscribeVisibility = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};
const useTabVisible = () => useSyncExternalStore(subscribeVisibility, () => document.visibilityState === "visible", () => true);

export type ListenerState = "off" | "listening" | "idle" | "denied" | "unsupported";

/**
 * Hands-free listening. Audio goes to the browser's speech service only; we never record or store it, and
 * understanding the commands happens on this device (no AI cost). Only "nex, <question>" is sent to the AI.
 * - Pauses while nex is speaking (so it doesn't hear itself) and while the tab is hidden.
 * - Switches itself off after `idleMs` with nothing heard (state "idle"; call resume()).
 * - Uses the speech engine's alternatives: `pick` chooses the one that makes sense (e.g. "homely" over "only").
 * - `interim` shows the words as they're being heard, so the cook can see it's working.
 */
function useBrowserListener(opts: {
  enabled: boolean;
  paused: boolean;
  lang: "en" | "hi" | "hinglish";
  onPhrase: (text: string, alternatives: string[]) => void;
  pick?: (alternatives: string[]) => string;
  idleMs?: number;
}) {
  const { enabled, paused, lang } = opts;
  const idleMs = opts.idleMs ?? 3 * 60_000;
  const onPhrase = useRef(opts.onPhrase);
  const pick = useRef(opts.pick);
  useEffect(() => {
    onPhrase.current = opts.onPhrase;
    pick.current = opts.pick;
  });
  const visible = useTabVisible();
  const [state, setState] = useState<ListenerState>("off");
  const [idle, setIdle] = useState(false);
  const [heard, setHeard] = useState("");
  const [interim, setInterim] = useState("");

  useEffect(() => {
    const R = Recognition();
    if (!enabled || paused || idle || !visible || !R) return;
    let stopped = false;
    const r = new R();
    r.lang = lang === "hi" ? "hi-IN" : "en-IN";
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 3;
    let idleTimer = setTimeout(goIdle, idleMs);
    function goIdle() {
      stopped = true;
      r.abort();
      setIdle(true);
      setInterim("");
    }
    r.onresult = (e) => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(goIdle, idleMs);
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (!res.isFinal) {
          setInterim(res[0].transcript.trim());
          continue;
        }
        const alts = Array.from(res, (a) => a.transcript.trim()).filter(Boolean);
        if (!alts.length) continue;
        const t = pick.current ? pick.current(alts) : alts[0];
        setInterim("");
        setHeard(t);
        onPhrase.current(t, alts);
      }
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
        stopped = true;
        setState("denied");
      }
    };
    r.onend = () => {
      if (stopped) return;
      // Chrome ends continuous sessions after a silence; restart quickly so words aren't missed.
      setTimeout(() => {
        if (!stopped) {
          try {
            r.start();
          } catch {
            /* already started */
          }
        }
      }, 80);
    };
    try {
      r.start();
      setTimeout(() => !stopped && setState("listening"), 0);
    } catch {
      /* ignore */
    }
    return () => {
      stopped = true;
      clearTimeout(idleTimer);
      r.onend = null;
      r.abort();
      setTimeout(() => setState((s) => (s === "denied" ? s : "off")), 0);
    };
  }, [enabled, paused, idle, visible, lang, idleMs]);

  const resume = useCallback(() => setIdle(false), []);
  const supported = useCallback(() => recognitionSupported(), []);
  const shown: ListenerState = !Recognition() ? "unsupported" : enabled && idle ? "idle" : state;
  return { state: shown, heard, interim, resume, supported };
}

/* ---------- which hearing engine: admin → AI models → Speech to text ---------- */

type HearingMode = "loading" | "browser" | "openai" | "auto";
let hearingMode: HearingMode = "loading";
let hearingFetch: Promise<void> | null = null;
const hearingSubs = new Set<() => void>();
const setHearingMode = (m: HearingMode) => {
  hearingMode = m;
  hearingSubs.forEach((f) => f());
};
function useHearingMode(): HearingMode {
  const mode = useSyncExternalStore(
    (cb) => {
      hearingSubs.add(cb);
      return () => hearingSubs.delete(cb);
    },
    () => hearingMode,
    () => "loading" as HearingMode,
  );
  useEffect(() => {
    hearingFetch ??= fetch("/api/voice-config", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { hearing?: string }) => {
        const cloud = cloudHearingSupported();
        if (j.hearing === "auto") {
          // Auto: the browser listens and OpenAI re-hears its misses; no browser recognition (Firefox) → OpenAI does it all.
          setHearingMode(recognitionSupported() && cloud ? "auto" : cloud ? "openai" : "browser");
        } else setHearingMode(j.hearing?.startsWith("openai:") && cloud ? "openai" : "browser");
      })
      .catch(() => setHearingMode("browser"));
  }, []);
  return mode;
}

/* ---------- Auto hearing's listening language, learned from what OpenAI had to re-hear ---------- */
let listenLang: ListenLang | null = null;
const listenSubs = new Set<() => void>();
const hindiHistory: number[] = [];
function getListenLang(): ListenLang {
  if (!listenLang) {
    try {
      listenLang = (localStorage.getItem("gk-listen-lang") as ListenLang) || "en-IN";
    } catch {
      listenLang = "en-IN";
    }
  }
  return listenLang;
}
function learnFrom(text: string) {
  hindiHistory.push(hindiShare(text));
  while (hindiHistory.length > 6) hindiHistory.shift();
  const next = nextListenLang(getListenLang(), hindiHistory);
  if (next !== listenLang) {
    listenLang = next;
    hindiHistory.length = 0;
    try {
      localStorage.setItem("gk-listen-lang", next);
    } catch {
      /* ignore */
    }
    listenSubs.forEach((f) => f());
  }
}
const useListenLang = () =>
  useSyncExternalStore(
    (cb) => {
      listenSubs.add(cb);
      return () => listenSubs.delete(cb);
    },
    getListenLang,
    () => "en-IN" as ListenLang,
  );

/** Extra help that comes with a phrase. In Auto hearing, `retranscribe` re-hears the same audio with OpenAI. */
export interface PhraseMeta {
  retranscribe?: () => Promise<string | null>;
}

/**
 * Hands-free listening, with the engine the admin chose:
 * - Auto (default): the browser listens (free, instant); the device also keeps a short recording of each phrase,
 *   and only when the browser's words don't make sense is that recording re-heard by OpenAI. The browser's
 *   listening language adapts (Hindi vs English/Hinglish) to how the cook speaks.
 * - OpenAI: only the seconds where someone speaks are sent, never stored. - Browser: free, no recording.
 * Pauses while nex speaks and while the tab is hidden; switches itself off after `idleMs` quiet (resume()).
 * `hints` (recipe words) help OpenAI spell "hing", "hara dhaniya", "sukhi lal mirch" right.
 */
export function useListener(opts: {
  enabled: boolean;
  paused: boolean;
  lang: "en" | "hi" | "hinglish";
  onPhrase: (text: string, alternatives: string[], meta?: PhraseMeta) => void;
  pick?: (alternatives: string[]) => string;
  idleMs?: number;
  hints?: string;
  recipeId?: string | null;
}) {
  const hearing = useHearingMode();
  const mic = useMics();
  // The browser's recognizer can only use the system default mic: with a headset (or any other mic) chosen,
  // Auto hearing listens through the app's own recorder instead, so the headset is really used.
  const mode: HearingMode = hearing === "auto" && mic.notDefault && cloudHearingSupported() ? "openai" : hearing;
  const learned = useListenLang();
  const visible = useTabVisible();
  const cloud = useCloudListener({
    enabled: opts.enabled && (mode === "openai" || mode === "auto"),
    paused: opts.paused,
    visible,
    lang: opts.lang,
    onPhrase: opts.onPhrase,
    idleMs: opts.idleMs ?? 3 * 60_000,
    hints: opts.hints,
    recipeId: opts.recipeId,
    onUnavailable: () => setHearingMode("browser"),
    recordOnly: mode === "auto",
    micId: mic.chosen,
  });
  const browser = useBrowserListener({
    ...opts,
    enabled: opts.enabled && (mode === "browser" || mode === "auto"),
    lang: mode === "auto" ? (learned === "hi-IN" ? "hi" : "en") : opts.lang,
    onPhrase:
      mode === "auto"
        ? (t, alts) =>
            opts.onPhrase(t, alts, {
              retranscribe: async () => {
                const better = await cloud.retranscribe();
                if (better) learnFrom(better);
                return better;
              },
            })
        : opts.onPhrase,
  });
  if (mode === "openai") return { state: cloud.state as ListenerState, heard: cloud.heard, interim: "", work: cloud.work, resume: cloud.resume, engine: "openai" as const };
  const resume = () => {
    browser.resume();
    cloud.resume();
  };
  return { ...browser, resume, state: mode === "loading" && opts.enabled ? ("off" as ListenerState) : browser.state, work: null, engine: mode === "auto" ? ("auto" as const) : ("browser" as const) };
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
