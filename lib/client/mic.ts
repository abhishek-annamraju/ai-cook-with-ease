"use client";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Which microphone to listen with. The app picks a headset automatically when one is connected (AirPods,
 * Bluetooth buds, a wired headset) and the cook can choose any mic. Note: the browser's own speech recognition
 * always uses the computer's default mic; when the chosen mic isn't the default, hearing switches to the app's
 * own recorder (OpenAI), which can use any mic.
 */
export interface Mic {
  id: string;
  label: string;
  groupId: string;
  headset: boolean;
}
interface MicState {
  mics: Mic[];
  chosen: string | null; // deviceId
  pinned: boolean; // the cook chose it themselves: no automatic switching
  notDefault: boolean; // chosen mic isn't the system default (the browser recognizer can't use it)
  headsetInUse: boolean; // listening through headphones (nex can't hear itself: interrupting is easy)
  note: string | null; // "Listening with your AirPods" (shown once after an automatic switch)
}

const HEADSET = /headset|headphone|airpods|buds|bluetooth|hands-?free|earphone|earbud|jabra|bose|sony wh|sony wf|beats|boat|oneplus buds|galaxy buds|pixel buds/i;
const KEY = "gk-mic";
let state: MicState = { mics: [], chosen: null, pinned: false, notDefault: false, headsetInUse: false, note: null };
const subs = new Set<() => void>();
const set = (p: Partial<MicState>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
const load = () => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const j = JSON.parse(raw) as { chosen?: string; pinned?: boolean };
      state = { ...state, chosen: j.chosen ?? null, pinned: Boolean(j.pinned) };
    }
  } catch {
    /* ignore */
  }
};
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ chosen: state.chosen, pinned: state.pinned }));
  } catch {
    /* ignore */
  }
};

/** Re-reads the list of mics; switches to a newly connected headset unless the cook pinned a choice. */
export async function refreshMics(askPermission = false) {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
  let devices = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[]);
  if (askPermission && devices.filter((d) => d.kind === "audioinput").every((d) => !d.label)) {
    // Labels are hidden until the site may use the mic: ask once, then read them.
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
      devices = await navigator.mediaDevices.enumerateDevices();
    } catch {
      /* denied: the list stays unnamed */
    }
  }
  const inputs = devices.filter((d) => d.kind === "audioinput");
  const def = inputs.find((d) => d.deviceId === "default");
  const mics: Mic[] = inputs
    .filter((d) => d.deviceId !== "default" && d.deviceId !== "communications")
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}`, groupId: d.groupId, headset: HEADSET.test(d.label) }));
  const before = new Set(state.mics.map((m) => m.id));
  let chosen = state.chosen && mics.some((m) => m.id === state.chosen) ? state.chosen : null; // unplugged → back to default
  let note: string | null = null;
  if (!state.pinned) {
    const newHeadset = mics.find((m) => m.headset && (!before.has(m.id) || !state.mics.length));
    const current = mics.find((m) => m.id === chosen);
    if (newHeadset && newHeadset.id !== chosen) {
      chosen = newHeadset.id;
      note = `Listening with ${newHeadset.label.replace(/\s*\(.*?\)\s*/g, " ").trim()}`;
    } else if (current && !current.headset && mics.some((m) => m.headset)) {
      chosen = mics.find((m) => m.headset)!.id;
    } else if (!mics.some((m) => m.headset) && current && !state.pinned) {
      chosen = null; // headset gone: the default mic again
    }
  }
  const chosenMic = mics.find((m) => m.id === chosen);
  const notDefault = Boolean(chosenMic && def && def.groupId !== chosenMic.groupId);
  const headsetInUse = chosenMic ? chosenMic.headset : HEADSET.test(def?.label ?? "");
  set({ mics, chosen, notDefault, headsetInUse, note: note ?? state.note });
  save();
}

/** The cook picked a mic (or "" for the system default): remembered, and no more automatic switching. */
export function chooseMic(id: string) {
  set({ chosen: id || null, pinned: Boolean(id), note: null });
  save();
  void refreshMics();
}
export const clearMicNote = () => set({ note: null });
export const chosenMicId = () => state.chosen;

let started = false;
export function useMics(): MicState {
  const s = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
    () => state,
  );
  useEffect(() => {
    if (started || typeof navigator === "undefined" || !navigator.mediaDevices) return;
    started = true;
    load();
    void refreshMics();
    navigator.mediaDevices.addEventListener?.("devicechange", () => void refreshMics());
  }, []);
  return s;
}
