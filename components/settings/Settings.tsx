"use client";
import { signOut, updateProfile, useProfile } from "@/lib/client/profile";
import { PERSONAS, type PersonaId } from "@/lib/personas";
import { MicPicker } from "@/components/ui/MicPicker";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useHydrated } from "@/lib/client/useHydrated";
import { usePrefs, type Prefs } from "@/lib/client/prefs";
import { useLibrary } from "@/lib/client/library";
import { recognitionSupported, speechSupported } from "@/lib/client/speech";
import festivals from "@/data/festivals.json";
import { Nex } from "@/components/ui/Nex";
import { openUpsell, sponsoredOn, usePlan } from "@/lib/client/plan";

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
  if (!hydrated) return <div className="mx-auto max-w-2xl px-4 py-8" aria-busy="true" />;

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
    <div className="mx-auto w-full max-w-[1440px] space-y-4 px-4 py-6 lg:flex lg:h-full lg:flex-col lg:px-8 lg:py-5">
      <h1 className="font-display text-3xl font-bold">Settings</h1>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5 lg:min-h-0 lg:flex-1 lg:content-start">
        <section className="card divide-y divide-border px-4 py-1" aria-labelledby="nex-h">
          <h2 id="nex-h" className="flex items-center gap-3 py-3 font-display text-xl font-bold">
            <Nex mood={p.ageBand === "young" ? "cool" : p.ageBand === "middle" ? "explaining" : "grateful"} size={44} />
            How nex talks
          </h2>
          <Choice legend="Your age" value={p.ageBand} options={[["young", "Under 35"], ["middle", "35–55"], ["older", "55+"]] as const} onChange={(ageBand) => p.set({ ageBand })} />
          <Choice legend="Language" value={p.language} options={[["hinglish", "Hinglish"], ["en", "English"], ["hi", "हिंदी"]] as const} onChange={(language) => p.set({ language })} />
          <Toggle k="talkLess" label="Talk less" />
        </section>

        <section className="card divide-y divide-border px-4 py-1" aria-labelledby="cook-h">
          <h2 id="cook-h" className="py-3 font-display text-xl font-bold">🍳 Cooking</h2>
          <Toggle k="voiceOn" label="Read steps aloud" hint={speechSupported() ? undefined : "Not in this browser"} disabled={!speechSupported()} />
          <Toggle k="handsFree" label="Voice commands" hint={recognitionSupported() ? "Audio is never stored" : "Not in this browser"} disabled={!recognitionSupported()} />
          <div className="py-1">
            <MicPicker />
            <p className="mt-1 text-xs text-muted">Headphones with a mic are picked automatically when connected. You can choose any mic here.</p>
          </div>
          <Toggle k="simpleSteps" label="Simple words" />
          <Choice legend="Measure in" value={p.measure} options={[["indian", "Bowls (katori)"], ["metric", "Grams"], ["us", "Cups"]] as const} onChange={(measure) => p.set({ measure })} />
        </section>

        <section className="card divide-y divide-border px-4 py-1" aria-labelledby="see-h">
          <h2 id="see-h" className="py-3 font-display text-xl font-bold">👀 Comfort</h2>
          <Toggle k="elder" label="Large text" />
          <Toggle k="reducedMotion" label="Less movement" />
          <label className="block py-3">
            <span className="mb-1 block font-semibold">Region (festivals)</span>
            <select value={p.region} onChange={(e) => p.set({ region: e.target.value })} className="w-full">
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
        </section>

        <PlanCard />

        <section className="card space-y-3 p-4" aria-labelledby="data-h">
          <h2 id="data-h" className="font-display text-xl font-bold">🔒 Your data</h2>
          <p>Saved <b>only on this phone</b> · {count} recipe{count === 1 ? "" : "s"}</p>
          <div className="flex flex-col gap-2">
            <button className="btn btn-ghost" onClick={exportData}>⬇ Download</button>
            <button className="btn btn-ghost !text-chilli" onClick={deleteAll}>🗑 Delete all</button>
          </div>
          {wiped && <p role="status" className="font-semibold text-leaf">Deleted.</p>}
          <p className="text-sm"><Link className="underline" href="/privacy">Privacy</Link> · <Link className="underline" href="/terms">Terms</Link></p>
        </section>
      </div>
    </div>
  );
}

/** Plan (demo) and sponsored content: the only place, with the free-limit prompt, that leads to Plans. */
function PlanCard() {
  const plan = usePlan();
  const router = useRouter();
  const me = useProfile((s) => (s.current ? s.profiles[s.current] : null));
  const on = sponsoredOn(plan);
  return (
    <section className="card divide-y divide-border px-4 py-1" aria-labelledby="plan-h">
      <h2 id="plan-h" className="flex items-center justify-between py-3 font-display text-xl font-bold">
        <span>⭐ You &amp; your plan</span>
        <Link href="/pricing" className="text-base font-semibold text-primary underline">
          Plans
        </Link>
      </h2>
      {me && (
        <div className="space-y-2 py-3">
          <p className="flex items-center justify-between gap-2">
            <span>
              Cooking as <b>{me.name}</b>
            </span>
            <button className="text-sm font-semibold text-primary underline" onClick={signOut}>
              Not you? Switch
            </button>
          </p>
          <label className="block">
            <span className="mb-1 block text-sm text-muted">Cooking for</span>
            <select value={me.persona ?? ""} onChange={(e) => updateProfile({ persona: (e.target.value || null) as PersonaId | null })} className="w-full">
              {PERSONAS.map((x) => (
                <option key={x.id} value={x.id}>{x.label}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <p className="py-3">
        You&rsquo;re on <b>{plan.plan === "free" ? "Free" : plan.plan === "pro" ? "Pro" : "Household"}</b>
        {plan.plan !== "free" && <span className="text-muted"> (demo preview)</span>}.
      </p>
      <label className="flex min-h-[52px] cursor-pointer items-center gap-3 py-2">
        <input type="checkbox" role="switch" className="!min-h-0 !w-6 h-6 shrink-0 accent-[var(--primary)]" checked={on} onChange={(e) => plan.set({ sponsored: e.target.checked })} />
        <span className="flex-1">
          <span className="font-semibold">Sponsored content</span>
          <span className="block text-sm text-muted">Labelled brand swaps and tips, never while you cook.</span>
        </span>
      </label>
      <button
        className="flex w-full items-center justify-between gap-3 py-3 text-left"
        onClick={() => {
          if (plan.plan === "free" && !openUpsell("Premium regional voices are part of Pro: nex in Tamil, Telugu, Bengali, Marathi and more.")) router.push("/pricing");
        }}
      >
        <span>
          <span className="block font-semibold">Premium regional voices</span>
          <span className="block text-sm text-muted">Tamil, Telugu, Bengali, Marathi…</span>
        </span>
        <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-bold text-primary">{plan.plan === "free" ? "Pro" : "Included"}</span>
      </button>
    </section>
  );
}

