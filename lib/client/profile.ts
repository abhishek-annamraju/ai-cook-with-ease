"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { usePrefs, type Prefs } from "@/lib/client/prefs";
import { cleanName, nameKey, type PersonaId, type UseId } from "@/lib/personas";

/**
 * Name-based profiles on THIS device (no accounts, no password, nothing sent to a server): the cook types their
 * name, and next time taps it (or types it) to come back to their settings. Who's signed in lasts for the browser
 * session, so a shared phone asks "Who's cooking?" each time it's opened.
 */
const PREF_KEYS = ["ageBand", "language", "talkLess", "voiceOn", "handsFree", "measure", "ingredientView", "tempUnit", "elder", "reducedMotion", "simpleSteps", "region"] as const;
type PrefSnapshot = Partial<Pick<Prefs, (typeof PREF_KEYS)[number]>>;

export interface Profile {
  name: string;
  persona: PersonaId | null;
  uses: UseId[];
  prefs: PrefSnapshot;
  createdAt: string;
  lastSeen: string;
}

interface ProfileState {
  profiles: Record<string, Profile>;
  current: string | null; // key of who's cooking (this browser session only)
  set: (p: Partial<Omit<ProfileState, "set">>) => void;
}

const SESSION_KEY = "gk-who";

export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({ profiles: {}, current: null, set: (p) => set(p) }),
    {
      name: "gk-profiles",
      version: 1,
      partialize: ({ profiles }) => ({ profiles }), // who's signed in is NOT kept between sessions
      onRehydrateStorage: () => (state) => {
        const who = typeof window !== "undefined" ? sessionStorage.getItem(SESSION_KEY) : null;
        if (state && who && state.profiles[who]) state.set({ current: who });
      },
    },
  ),
);

const snapshot = (): PrefSnapshot => {
  const p = usePrefs.getState();
  return Object.fromEntries(PREF_KEYS.map((k) => [k, p[k]])) as PrefSnapshot;
};

export const currentProfile = (): Profile | null => {
  const s = useProfile.getState();
  return s.current ? s.profiles[s.current] ?? null : null;
};

/** Sign back in by name (case and spacing don't matter). Restores that cook's settings. False if no such name. */
export function signIn(name: string): boolean {
  const key = nameKey(name);
  const s = useProfile.getState();
  const p = s.profiles[key];
  if (!key || !p) return false;
  // Switch who's signed in first, so restoring their settings isn't saved over the previous cook's.
  s.set({ current: key, profiles: { ...s.profiles, [key]: { ...p, lastSeen: new Date().toISOString() } } });
  sessionStorage.setItem(SESSION_KEY, key);
  usePrefs.getState().set(p.prefs);
  return true;
}

/** A new cook: name, who they cook for and what for. Starts from the current settings. */
export function createProfile(name: string, persona: PersonaId | null, uses: UseId[]): string {
  const key = nameKey(name);
  const now = new Date().toISOString();
  const s = useProfile.getState();
  // A new cook starts from the app's defaults (not the last cook's language or units), plus the age they just chose.
  const defaults = Object.fromEntries(PREF_KEYS.map((k) => [k, usePrefs.getInitialState()[k]])) as PrefSnapshot;
  const prefs: PrefSnapshot = { ...defaults, ageBand: usePrefs.getState().ageBand };
  s.set({ current: key, profiles: { ...s.profiles, [key]: { name: cleanName(name), persona, uses, prefs, createdAt: now, lastSeen: now } } });
  sessionStorage.setItem(SESSION_KEY, key);
  usePrefs.getState().set(prefs);
  return key;
}

export function updateProfile(patch: Partial<Pick<Profile, "persona" | "uses">>) {
  const s = useProfile.getState();
  if (!s.current || !s.profiles[s.current]) return;
  s.set({ profiles: { ...s.profiles, [s.current]: { ...s.profiles[s.current], ...patch } } });
}

/** "Not you?": keep this cook's settings, then ask "Who's cooking?" again. */
export function signOut() {
  sessionStorage.removeItem(SESSION_KEY);
  useProfile.getState().set({ current: null });
}

// Whatever the signed-in cook changes (language, age, units…) is remembered under their name.
if (typeof window !== "undefined") {
  usePrefs.subscribe(() => {
    const s = useProfile.getState();
    if (!s.current || !s.profiles[s.current]) return;
    s.set({ profiles: { ...s.profiles, [s.current]: { ...s.profiles[s.current], prefs: snapshot() } } });
  });
}
