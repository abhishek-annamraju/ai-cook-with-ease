"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { Nex } from "@/components/ui/Nex";
import { openTutorial } from "@/components/ui/Tutorial";
import { useHydrated } from "@/lib/client/useHydrated";
import { usePrefs } from "@/lib/client/prefs";
import { isDemoMode } from "@/lib/client/demo";
import { createProfile, signIn, useProfile } from "@/lib/client/profile";
import { PERSONAS, USES, cleanName, nameKey, type PersonaId, type UseId } from "@/lib/personas";

type Step = "who" | "name" | "persona" | "uses";

// Pages that never ask: the cook's helper, cooking in progress, admin, /test and the legal pages.
const QUIET = /^\/(helper|admin|test|privacy|terms|takedown|share)(\/|$)|\/cook(\/|$)/;

/**
 * First open: name → who they cook for → what for (+ age). Next time: "Who's cooking?" — tap or type the name.
 * Profiles live on this device only (no password, no account).
 */
export function Welcome() {
  const hydrated = useHydrated();
  const path = usePathname() ?? "/";
  const profiles = useProfile((s) => s.profiles);
  const current = useProfile((s) => s.current);
  const known = Object.values(profiles).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
  const [step, setStep] = useState<Step | null>(null);
  const [name, setName] = useState("");
  const [persona, setPersona] = useState<PersonaId | null>(null);
  const [uses, setUses] = useState<UseId[]>([]);
  const { ageBand, set: setPrefs } = usePrefs();
  const input = useRef<HTMLInputElement>(null);

  const open = hydrated && !current && !QUIET.test(path) && !isDemoMode();
  const shown: Step = step ?? (known.length ? "who" : "name");
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open, shown]);
  if (!open) return null;

  const firstName = cleanName(name).split(" ")[0];
  const finish = () => {
    createProfile(name, persona, uses);
    setStep(null);
    if (!usePrefs.getState().onboarded && path === "/") setTimeout(openTutorial, 400); // first time: the short tour
  };
  const submitName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanName(name)) return;
    if (signIn(name)) return setStep(null); // a returning cook typed their name
    setStep("persona");
  };

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-background/95 p-4 backdrop-blur" role="dialog" aria-modal="true" aria-labelledby="welcome-h">
      <div className="card w-full max-w-lg space-y-4 p-6">
        {shown === "who" && (
          <>
            <div className="flex items-center gap-3">
              <Nex mood="hello" size={64} />
              <h1 id="welcome-h" className="font-display text-2xl font-bold">Who&rsquo;s cooking?</h1>
            </div>
            <ul className="flex flex-wrap gap-2" aria-label="Cooks on this device">
              {known.map((p) => (
                <li key={p.name}>
                  <button className="chip !min-h-[44px] !px-4 text-lg" onClick={() => signIn(p.name)}>
                    {p.name}
                  </button>
                </li>
              ))}
            </ul>
            <form onSubmit={submitName} className="space-y-2">
              <label htmlFor="who-name" className="block text-sm text-muted">Or type your name</label>
              <div className="flex gap-2">
                <input ref={input} id="who-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoComplete="given-name" className="flex-1" />
                <button className="btn btn-primary" disabled={!cleanName(name)}>Go</button>
              </div>
              {cleanName(name) && !profiles[nameKey(name)] && <p className="text-sm text-muted">New here? We&rsquo;ll set you up in two quick questions.</p>}
            </form>
          </>
        )}

        {shown === "name" && (
          <form onSubmit={submitName} className="space-y-4">
            <div className="flex items-center gap-3">
              <Nex mood="hello" size={64} />
              <div>
                <h1 id="welcome-h" className="font-display text-2xl font-bold">Hi, I&rsquo;m nex!</h1>
                <p className="text-muted">I&rsquo;ll cook with you, hands-free. What should I call you?</p>
              </div>
            </div>
            <label htmlFor="new-name" className="sr-only">Your name</label>
            <input ref={input} id="new-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Your name" autoComplete="given-name" className="w-full text-lg" />
            <button className="btn btn-primary w-full" disabled={!cleanName(name)}>Continue</button>
            <p className="text-xs text-muted">Saved only on this device. Next time, just tap your name.</p>
          </form>
        )}

        {shown === "persona" && (
          <div className="space-y-3">
            <h1 id="welcome-h" className="font-display text-2xl font-bold">Who are you cooking for, {firstName}?</h1>
            <div className="grid gap-2" role="radiogroup" aria-label="Who you cook for">
              {PERSONAS.map((p) => (
                <button
                  key={p.id}
                  role="radio"
                  aria-checked={persona === p.id}
                  className={clsx("flex items-center gap-3 rounded-2xl border-2 px-4 py-2.5 text-left", persona === p.id ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-2")}
                  onClick={() => {
                    setPersona(p.id);
                    setUses(p.id === "helper" ? ["helper", "everyday"] : p.id === "family" ? ["everyday", "healthy"] : p.id === "learner" ? ["learn"] : p.id === "abroad" ? ["everyday", "festivals"] : ["everyday", "snacks"]);
                    setStep("uses");
                  }}
                >
                  <span aria-hidden className="text-2xl">{p.icon}</span>
                  <span>
                    <span className="block font-semibold">{p.label}</span>
                    <span className="block text-sm text-muted">{p.hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {shown === "uses" && (
          <div className="space-y-4">
            <h1 id="welcome-h" className="font-display text-2xl font-bold">What will you use nex for?</h1>
            <div className="flex flex-wrap gap-2" role="group" aria-label="What you'll use nex for (pick any)">
              {USES.map((u) => (
                <button key={u.id} className="chip" aria-pressed={uses.includes(u.id)} onClick={() => setUses(uses.includes(u.id) ? uses.filter((x) => x !== u.id) : [...uses, u.id])}>
                  {u.label}
                </button>
              ))}
            </div>
            <div>
              <p className="mb-1.5 text-sm text-muted">Your age, so I talk to you right</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Your age">
                {([["young", "Under 35"], ["middle", "35–55"], ["older", "55+"]] as const).map(([id, label]) => (
                  <button key={id} className="chip" aria-pressed={ageBand === id} onClick={() => setPrefs({ ageBand: id })}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button className="btn btn-ghost" onClick={() => setStep("persona")}>← Back</button>
              <button className="btn btn-primary flex-1" onClick={finish}>Let&rsquo;s cook, {firstName}!</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
