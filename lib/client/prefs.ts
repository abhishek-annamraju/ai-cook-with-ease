"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AgeBand } from "@/lib/ai/prompts/nex_persona";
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
  ingredientView: "type" | "step"; // ingredients list grouped by kind (shopping) or by cooking stage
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
      language: "en",
      talkLess: false,
      voiceOn: true,
      handsFree: false,
      measure: "us", // cups and spoons: the app is in English by default (katori / grams are a tap away)
      ingredientView: "type",
      tempUnit: "C",
      elder: false,
      reducedMotion: false,
      simpleSteps: true,
      region: "All India",
      set: (p) => set(p),
    }),
    {
      name: "gk-prefs",
      version: 2,
      // v2: English is the default, so cooks still on the old default (katori/chammach) move to cups and spoons.
      migrate: (state, version) => {
        const s = state as Partial<Prefs>;
        if (version < 2 && s.language === "en" && s.measure === "indian") s.measure = "us";
        return s as Prefs;
      },
    },
  ),
);
