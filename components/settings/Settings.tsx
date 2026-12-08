"use client";
import Link from "next/link";
import { useState } from "react";
import { useHydrated } from "@/lib/client/useHydrated";
import { usePrefs, type Prefs } from "@/lib/client/prefs";
import { useLibrary } from "@/lib/client/library";
import { recognitionSupported, speechSupported } from "@/lib/client/speech";
import festivals from "@/data/festivals.json";

const REGIONS = ["All India", ...new Set(festivals.festivals.flatMap((f) => f.regions).filter((r) => r !== "All India"))];

function Toggle({ k, label, hint, disabled }: { k: keyof Pick<Prefs, "talkLess" | "voiceOn" | "handsFree" | "elder" | "reducedMotion" | "simpleSteps">; label: string; hint?: string; disabled?: boolean }) {
  const v = usePrefs((s) => s[k]);
  const set = usePrefs((s) => s.set);
  return (
    <label className="flex min-h-[52px] cursor-pointer items-center gap-3 py-2">
      <input type="checkbox" role="switch" className="!min-h-0 !w-6 h-6 shrink-0 accent-[var(--primary)]" checked={v} disabled={disabled} onChange={(e) => set({ [k]: e.target.checked })} />
      <span className="flex-1">
        <span className="font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
    </label>
  );
}

function Choice<T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (v: T) => void }) {
  return (
    <fieldset className="py-2">
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([id, label]) => (
          <button key={id} type="button" className="chip" aria-pressed={value === id} onClick={() => onChange(id)}>{label}</button>
        ))}
      </div>
    </fieldset>
  );
}

export function Settings() {
  const hydrated = useHydrated();
  const p = usePrefs();
  const wipe = useLibrary((s) => s.wipe);
  const count = useLibrary((s) => Object.keys(s.items).length);
  const [wiped, setWiped] = useState(false);
  if (!hydrated) return <main className="mx-auto max-w-2xl px-4 py-8" aria-busy="true" />;

  function exportData() {
    const data = { exportedAt: new Date().toISOString(), prefs: localStorage.getItem("gk-prefs"), library: localStorage.getItem("gk-library") };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "grandmas-kitchen-notebook.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function deleteAll() {
    if (!confirm("Delete all your saved recipes, notes, photos and settings from this phone? This can't be undone.")) return;
    wipe();
    for (const k of Object.keys(localStorage)) if (k.startsWith("gk-")) localStorage.removeItem(k);
    sessionStorage.clear();
    setWiped(true);
  }

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
      <h1 className="font-display text-3xl font-bold">Settings</h1>

      <section className="card divide-y divide-border px-4 py-1" aria-labelledby="dadi-h">
        <h2 id="dadi-h" className="py-3 font-display text-xl font-bold">How Dadi talks</h2>
        <Choice legend="Your age (changes Dadi's tone)" value={p.ageBand} options={[["young", "Under 35"], ["middle", "35–55"], ["older", "Over 55"]] as const} onChange={(ageBand) => p.set({ ageBand })} />
        <Choice legend="Language" value={p.language} options={[["hinglish", "Hinglish"], ["en", "English"], ["hi", "हिंदी"]] as const} onChange={(language) => p.set({ language })} />
        <Toggle k="talkLess" label="Talk less" hint="Short answers, no stories." />
      </section>

      <section className="card divide-y divide-border px-4 py-1" aria-labelledby="cook-h">
        <h2 id="cook-h" className="py-3 font-display text-xl font-bold">Cooking</h2>
        <Toggle k="voiceOn" label="Read steps aloud" hint={speechSupported() ? "Uses your phone's own voice." : "Your browser can't speak."} disabled={!speechSupported()} />
        <Toggle k="handsFree" label="Hands-free voice commands" hint={recognitionSupported() ? "Say “agla”, “dobara”, “kitna jeera?”. Your browser's speech service hears you; we never record or store audio." : "Not available in this browser (try Chrome or Safari)."} disabled={!recognitionSupported()} />
        <Toggle k="simpleSteps" label="Simple words for steps" hint="You can always see the creator's exact words." />
        <Choice legend="Measurements" value={p.measure} options={[["indian", "Katori & chammach"], ["metric", "Grams & ml"], ["us", "Cups & spoons"]] as const} onChange={(measure) => p.set({ measure })} />
        <label className="block py-3">
          <span className="mb-1 block font-semibold">Your region (for festival ideas)</span>
          <select value={p.region} onChange={(e) => p.set({ region: e.target.value })} className="w-full">
            {REGIONS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
      </section>

      <section className="card divide-y divide-border px-4 py-1" aria-labelledby="see-h">
        <h2 id="see-h" className="py-3 font-display text-xl font-bold">Seeing & moving</h2>
        <Toggle k="elder" label="Large text" hint="Bigger letters and buttons everywhere." />
        <Toggle k="reducedMotion" label="Less movement" hint="Stops the little animations. (We also follow your phone's setting.)" />
      </section>

      <section className="card space-y-3 p-4" aria-labelledby="data-h">
        <h2 id="data-h" className="font-display text-xl font-bold">Your data</h2>
        <p>Your recipes, notes, ratings and photos are saved <b>only on this phone</b> ({count} recipe{count === 1 ? "" : "s"}). We don&rsquo;t have accounts yet, so nothing personal is on our servers.</p>
        <p className="text-sm text-muted">Recipes you import are shared with other cooks who paste the same link (that&rsquo;s what makes them instant). They contain the creator&rsquo;s recipe, never anything about you.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-ghost" onClick={exportData}>⬇ Download my data</button>
          <button className="btn btn-ghost !text-chilli" onClick={deleteAll}>🗑 Delete everything on this phone</button>
        </div>
        {wiped && <p role="status" className="font-semibold text-leaf">Done. Everything is deleted from this phone.</p>}
        <p className="text-sm"><Link className="underline" href="/privacy">Privacy</Link> · <Link className="underline" href="/terms">Terms</Link></p>
      </section>
    </main>
  );
}
