"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AgeBand } from "@/lib/ai/prompts/dadi_persona";
import type { MeasureSystem } from "@/lib/units";

export interface Prefs {
  onboarded: boolean;
  cookCoachSeen: boolean;
  ageBand: AgeBand;
  language: "en" | "hi" | "hinglish";
  talkLess: boolean;
  voiceOn: boolean; // read steps aloud in cook mode
  handsFree: boolean; // listen for voice commands
  measure: MeasureSystem;
  tempUnit: "C" | "F";
  elder: boolean; // large-text mode
  reducedMotion: boolean;
  simpleSteps: boolean; // show ELI5 wording by default
  region: string; // for festival nudges
  set: (p: Partial<Omit<Prefs, "set">>) => void;
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      onboarded: false,
      cookCoachSeen: false,
      ageBand: "young",
      language: "hinglish",
      talkLess: false,
      voiceOn: true,
      handsFree: false,
      measure: "indian",
      tempUnit: "C",
      elder: false,
      reducedMotion: false,
      simpleSteps: true,
      region: "All India",
      set: (p) => set(p),
    }),
    { name: "gk-prefs", version: 1 },
  ),
);
