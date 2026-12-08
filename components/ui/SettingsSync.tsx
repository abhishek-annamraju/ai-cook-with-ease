"use client";
import { useEffect } from "react";
import { usePrefs } from "@/lib/client/prefs";

/** Mirrors large-text and reduced-motion preferences onto <html>. */
export function SettingsSync() {
  const elder = usePrefs((s) => s.elder);
  const reduced = usePrefs((s) => s.reducedMotion);
  const language = usePrefs((s) => s.language);
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.elder = String(elder);
    el.dataset.motion = reduced ? "reduced" : "auto";
    el.lang = language === "hi" ? "hi" : "en-IN";
  }, [elder, reduced, language]);
  return null;
}

export const SETTINGS_INIT = `try{var p=JSON.parse(localStorage.getItem("gk-prefs")||"{}").state||{};var d=document.documentElement;d.dataset.elder=String(!!p.elder);d.dataset.motion=p.reducedMotion?"reduced":"auto";}catch(e){}`;
