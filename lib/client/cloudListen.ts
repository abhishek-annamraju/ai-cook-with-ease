"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Vad, downsample, encodeWav, rmsOf } from "@/lib/vad";
import { refreshMics } from "./mic";
import { heardText } from "@/lib/heard";

/**
 * Hands-free hearing with OpenAI speech to text (the admin's default). The microphone is analysed on this device:
 * only the stretch where someone is speaking (plus 0.4 s before, so the first word isn't clipped) is sent, as a
 * small 16 kHz WAV. Silence, steady noise (fan, tap) and nex's own voice are never sent. Nothing is stored.
 */
export type CloudState = "off" | "listening" | "idle" | "denied" | "unsupported";
export type CloudWork = "hearing" | "writing" | null;

// Tiny AudioWorklet: batches the mic's 128-sample blocks into ~43 ms frames for the loudness check.
const WORKLET = `class GkTap extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}
process(i){const c=i[0]&&i[0][0];if(c){for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===2048){this.port.postMessage(this.b.slice(0));this.n=0}}}return true}}
registerProcessor("gk-tap",GkTap);`;

export const cloudHearingSupported = () =>
  typeof window !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof AudioContext !== "undefined";

export function useCloudListener(opts: {
  enabled: boolean;
  paused: boolean;
  visible: boolean;
  lang: "en" | "hi" | "hinglish";
  onPhrase: (text: string, alternatives: string[]) => void;
  idleMs: number;
  /** Recipe words, so "hing" and "hara dhaniya" come back spelled right. */
  hints?: string;
  recipeId?: string | null;
  /** The server can't do OpenAI hearing (no key / switched off): fall back to the browser. */
  onUnavailable: () => void;
  /** Auto hearing: keep the spoken clips on the device and only send one when asked (takeClip), never on its own. */
  recordOnly?: boolean;
  /** The microphone to use (a headset); null = the system default. */
  micId?: string | null;
  /** The mic is a headset: nex can't hear itself, so interrupting takes only a normal voice. */
  headset?: boolean;
  /** The cook started talking over nex: stop nex (barge-in). */
  onBargeIn?: () => void;
}) {
  const { enabled, visible, lang, idleMs, micId } = opts;
  const live = useRef(opts);
  useEffect(() => {
    live.current = opts;
  });
  const [state, setState] = useState<CloudState>("off");
  const [idle, setIdle] = useState(false);
  const [heard, setHeard] = useState("");
  const [work, setWork] = useState<CloudWork>(null);
  // Auto hearing: the last few spoken clips (16 kHz WAV), newest last, and whether someone is speaking right now.
  const clips = useRef<Array<{ wav: Blob; endedAt: number }>>([]);
  const speakingNow = useRef(false);

  useEffect(() => {
    if (!enabled || idle || !visible) return;
    if (!cloudHearingSupported()) {
      setTimeout(() => setState("unsupported"), 0);
      return;
    }
    let stopped = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let teardown = () => {};
    let lastSpeech = Date.now();
    const idleTimer = setInterval(() => {
      if (Date.now() - lastSpeech > idleMs) {
        setIdle(true);
        setWork(null);
      }
    }, 5000);
    let queue = Promise.resolve();

    const send = (chunks: Float32Array[], rate: number) => {
      const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
      let o = 0;
      for (const c of chunks) {
        all.set(c, o);
        o += c.length;
      }
      const wav = encodeWav(downsample(all, rate));
      if (live.current.recordOnly) {
        clips.current.push({ wav: new Blob([wav], { type: "audio/wav" }), endedAt: Date.now() });
        while (clips.current.length > 3) clips.current.shift();
        return;
      }
      const form = new FormData();
      form.set("audio", new Blob([wav], { type: "audio/wav" }), "speech.wav");
      form.set("lang", lang);
      if (live.current.hints) form.set("hints", live.current.hints.slice(0, 600));
      if (live.current.recipeId) form.set("recipeId", live.current.recipeId);
      queue = queue.then(async () => {
        if (stopped) return;
        setWork("writing");
        try {
          const r = await fetch("/api/stt", { method: "POST", body: form });
          if (r.status === 409) return live.current.onUnavailable();
          const j = (await r.json().catch(() => ({}))) as { text?: string; confidence?: number | null };
          const text = heardText(j);
          if (text && !stopped) {
            setHeard(text);
            live.current.onPhrase(text, [text]);
          }
        } catch {
          /* network blip: the phrase is lost, the cook can say it again */
        } finally {
          setWork(null);
        }
      });
    };

    (async () => {
      const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: micId ? { ...audio, deviceId: { exact: micId } } : audio });
        } catch (e) {
          // The chosen mic was unplugged: use the default one.
          if (!micId || !(e instanceof DOMException) || !/Overconstrained|NotFound/.test(e.name)) throw e;
          stream = await navigator.mediaDevices.getUserMedia({ audio });
        }
        void refreshMics(); // mic names are readable now that the site may use the mic
      } catch (e) {
        setState(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "unsupported");
        return;
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      ctx = new AudioContext();
      const rate = ctx.sampleRate;
      const src = ctx.createMediaStreamSource(stream);
      const vad = new Vad();
      let pre: Float32Array[] = [];
      let preLen = 0;
      let rec: Float32Array[] = [];
      let loudMs = 0;
      let bargeAt = 0;
      const frameMs = (2048 / rate) * 1000;
      const keepPre = (f: Float32Array, sec: number) => {
        pre.push(f);
        preLen += f.length;
        while (preLen > rate * sec && pre.length > 1) preLen -= pre.shift()!.length;
      };
      const onFrame = (f: Float32Array) => {
        // nex is talking: don't record nex — but if the cook clearly starts talking, nex stops (barge-in) and the
        // last second of audio (kept here) starts their phrase. On headphones nex can't hear itself, so a normal
        // voice is enough; on speakers it takes a louder, longer sound, so nex doesn't interrupt itself.
        if (live.current.paused) {
          vad.reset();
          rec = [];
          setWork((w) => (w === "hearing" ? null : w));
          const level = rmsOf(f);
          const need = live.current.headset ? Math.max(0.03, vad.noiseFloor * 3) : Math.max(0.09, vad.noiseFloor * 8);
          loudMs = level >= need ? loudMs + frameMs : Math.max(0, loudMs - frameMs);
          keepPre(f, 1.2);
          if (live.current.onBargeIn && loudMs >= (live.current.headset ? 250 : 450)) {
            loudMs = 0;
            bargeAt = Date.now();
            live.current.onBargeIn();
          }
          return;
        }
        loudMs = 0;
        const ev = vad.push(rmsOf(f), performance.now());
        speakingNow.current = vad.isSpeaking;
        if (ev?.type === "start") {
          rec = [...pre, f];
          pre = [];
          preLen = 0;
          lastSpeech = Date.now();
          if (!live.current.recordOnly) setWork("hearing");
          return;
        }
        if (vad.isSpeaking) {
          rec.push(f);
          return;
        }
        if (ev?.type === "end") {
          const chunks = rec;
          rec = [];
          setWork(null);
          lastSpeech = Date.now();
          if (!ev.noise && ev.spokeMs >= 250) send(chunks, rate);
          return;
        }
        keepPre(f, Date.now() - bargeAt < 2500 ? 1.2 : 0.4); // right after a barge-in, keep the words said over nex
      };
      const sink = ctx.createGain();
      sink.gain.value = 0; // keeps the graph running without playing the mic back
      sink.connect(ctx.destination);
      if (ctx.audioWorklet) {
        const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
        try {
          await ctx.audioWorklet.addModule(url);
        } finally {
          URL.revokeObjectURL(url);
        }
        if (stopped) return;
        const node = new AudioWorkletNode(ctx, "gk-tap");
        node.port.onmessage = (e: MessageEvent<Float32Array>) => onFrame(e.data);
        src.connect(node).connect(sink);
        teardown = () => {
          node.port.onmessage = null;
          node.disconnect();
        };
      } else {
        // Older browsers: the deprecated ScriptProcessor still works everywhere AudioWorklet doesn't.
        const node = ctx.createScriptProcessor(2048, 1, 1);
        node.onaudioprocess = (e) => onFrame(new Float32Array(e.inputBuffer.getChannelData(0)));
        src.connect(node).connect(sink);
        teardown = () => {
          node.onaudioprocess = null;
          node.disconnect();
        };
      }
      if (!stopped) setState("listening");
    })().catch(() => setState("unsupported"));

    return () => {
      stopped = true;
      clearInterval(idleTimer);
      teardown();
      void ctx?.close().catch(() => undefined);
      stream?.getTracks().forEach((t) => t.stop()); // the mic light goes off
      setTimeout(() => {
        setState((s) => (s === "denied" || s === "unsupported" ? s : "off"));
        setWork(null);
      }, 0);
    };
  }, [enabled, idle, visible, lang, idleMs, micId]);

  const resume = useCallback(() => setIdle(false), []);

  /**
   * Auto hearing: the clip of what was just said (the browser's words didn't make sense), sent to OpenAI now.
   * Waits up to 1.5 s for the phrase to finish recording. Returns OpenAI's words, or null.
   */
  const retranscribe = useCallback(async (): Promise<string | null> => {
    const asked = Date.now();
    let clip: { wav: Blob; endedAt: number } | undefined;
    for (let i = 0; i < 16; i++) {
      clip = clips.current.at(-1);
      if (clip && clip.endedAt >= asked - 4000 && !speakingNow.current) break;
      clip = undefined;
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!clip) return null;
    clips.current = [];
    const form = new FormData();
    form.set("audio", clip.wav, "speech.wav");
    form.set("lang", live.current.lang);
    if (live.current.hints) form.set("hints", live.current.hints.slice(0, 600));
    if (live.current.recipeId) form.set("recipeId", live.current.recipeId);
    try {
      const r = await fetch("/api/stt", { method: "POST", body: form });
      const j = (await r.json().catch(() => ({}))) as { text?: string; confidence?: number | null };
      return heardText(j) || null;
    } catch {
      return null;
    }
  }, []);

  const shown: CloudState = enabled && idle ? "idle" : state;
  return { state: shown, heard, work, resume, retranscribe };
}
