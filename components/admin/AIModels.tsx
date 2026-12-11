"use client";
import { USD_TO_INR } from "@/lib/money";
import { useEffect, useState } from "react";
import { AI_TASKS, FIXED_SYSTEMS, MODEL_CHOICES, choiceById } from "@/lib/ai/tasks";

interface Choice {
  id: string;
  provider: "anthropic" | "openai" | "browser";
  model: string;
  label: string;
  available: boolean;
  perMillion: [number, number];
}
interface TaskView {
  id: string;
  label: string;
  what: string;
  group: string;
  defaultChoice: string;
  options: string[];
  current: string;
  autoModel: string | null;
  usingNow: { provider: string; model: string; via: "setting" | "default" | "fallback" } | null;
}
interface View {
  route?: "direct" | "openrouter";
  openrouter?: { key: boolean; credit: { used: number; limit: number | null } | null };
  saved: "database" | "memory";
  keys: { anthropic: boolean; openai: boolean; browser: boolean };
  choices: Choice[];
  fixed: typeof FIXED_SYSTEMS;
  tasks: TaskView[];
}

/** Demo mode: the same screen with the shipped defaults, read-only. */
const DEMO_VIEW: View = {
  saved: "database",
  keys: { anthropic: true, openai: true, browser: true },
  choices: MODEL_CHOICES.map((c) => ({ ...c, available: true, perMillion: [0, 0] })),
  fixed: FIXED_SYSTEMS,
  tasks: AI_TASKS.map((t) => ({
    ...t,
    current: t.defaultChoice,
    autoModel: t.tier === "main" ? "claude-opus-5-5 (main model from env)" : "claude-haiku-5-5 (cheap model from env)",
    usingNow: { provider: "anthropic", model: choiceById(t.defaultChoice)?.model ?? (t.tier === "main" ? "claude-opus-5-5" : "claude-haiku-5-5"), via: "default" },
  })),
};

const rupees = (usd: number) => `₹${Math.round(usd * USD_TO_INR).toLocaleString("en-IN")}`;
const price = (c: Choice) => (c.perMillion[0] ? ` · ${rupees(c.perMillion[0])} in / ${rupees(c.perMillion[1])} out per M tokens` : "");

/** Admin: which model each AI task uses. Defaults shown; change takes effect within ~15 s on every server. */
export function AIModels({ passkey, demo }: { passkey: string; demo: boolean }) {
  const [view, setView] = useState<View | null>(demo ? DEMO_VIEW : null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");

  useEffect(() => {
    if (demo) return;
    let live = true;
    fetch("/api/admin/settings", { headers: { "x-admin-passkey": passkey }, cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Failed");
        if (live) setView(j);
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : "Failed"));
    return () => {
      live = false;
    };
  }, [passkey, demo]);

  async function change(task: TaskView, choice: string) {
    if (demo) return;
    setStatus(`Saving ${task.label}…`);
    try {
      const r = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "content-type": "application/json", "x-admin-passkey": passkey },
        body: JSON.stringify({ task: task.id, choice }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Failed");
      setView(j);
      setStatus(`${task.label}: saved.`);
    } catch (e) {
      setStatus(`${task.label}: ${e instanceof Error ? e.message : "couldn't save"}.`);
    }
  }

  async function setRoute(route: "direct" | "openrouter") {
    if (demo) return;
    setStatus("Saving the AI route…");
    try {
      const r = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "content-type": "application/json", "x-admin-passkey": passkey },
        body: JSON.stringify({ route }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Failed");
      setView(j);
      setStatus(route === "openrouter" ? "AI route: OpenRouter." : "AI route: existing system.");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Couldn't save");
    }
  }

  if (error) return <p role="alert" className="font-semibold text-chilli">{error}</p>;
  if (!view) return <p className="text-muted">Loading…</p>;
  const groups = [...new Set(view.tasks.map((t) => t.group))];
  const choice = (id: string) => view.choices.find((c) => c.id === id);
  const defaultLabel = (t: TaskView) => {
    if (t.defaultChoice === "auto") return t.autoModel ?? "deployment default";
    const c = choice(t.defaultChoice);
    return c ? c.label + price(c) : t.defaultChoice;
  };

  return (
    <div className="space-y-4 lg:relative lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
      <p className="text-sm text-muted">
        {demo ? "Sample (demo): read-only. " : ""}
        Changes apply within about 15 seconds{view.saved === "database" ? " and are saved in the database." : " (no database: they reset on restart)."}
        {" "}Keys set: Claude {view.keys.anthropic ? "✓" : "✗"} · OpenAI {view.keys.openai ? "✓" : "✗"}. A model whose key is missing falls back to the other provider.
      </p>
      <p aria-live="polite" className="sr-only">{status}</p>

      {/* One switch for where AI text calls go. Video (Gemini), speech to text and nex's voice always stay direct. */}
      <section className="card flex flex-wrap items-center gap-x-6 gap-y-3 p-4" aria-labelledby="route-h">
        <div className="min-w-0 flex-1">
          <h2 id="route-h" className="font-semibold">AI route</h2>
          <p className="text-sm text-muted">
            Text AI (recipe parsing, understanding the cook, chat, versions, translation, Help!) on the same models, either with the existing provider keys or through OpenRouter. Video, speech to text and nex&rsquo;s voice stay direct. If OpenRouter fails, a call falls back to the existing system.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div role="group" aria-label="AI route" className="flex gap-1">
            <button className="chip" aria-pressed={(view.route ?? "direct") === "direct"} disabled={demo} onClick={() => setRoute("direct")}>
              Existing system
            </button>
            <button className="chip" aria-pressed={view.route === "openrouter"} disabled={demo || !view.openrouter?.key} onClick={() => setRoute("openrouter")} title={view.openrouter?.key ? undefined : "Add OPENROUTER_API_KEY first"}>
              OpenRouter
            </button>
          </div>
          <p className="text-xs text-muted">
            {!view.openrouter?.key
              ? "OpenRouter key: not set (OPENROUTER_API_KEY)"
              : view.openrouter.credit
                ? `OpenRouter credit used: $${view.openrouter.credit.used.toFixed(2)}${view.openrouter.credit.limit != null ? ` of $${view.openrouter.credit.limit.toFixed(2)}` : ""} (₹${Math.round(view.openrouter.credit.used * USD_TO_INR)})`
                : "OpenRouter key: set"}
          </p>
          {status && <p className="text-xs font-semibold" aria-hidden>{status}</p>}
        </div>
      </section>

      <section className="card p-4" aria-labelledby="fixed-h">
        <h2 id="fixed-h" className="mb-2 font-semibold">Voice &amp; video <span className="text-sm font-normal text-muted">· fixed for now (the alternatives are paid or send audio to another service)</span></h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          {view.fixed.map((f) => (
            <div key={f.label}>
              <dt className="text-xs text-muted">{f.label}</dt>
              <dd className="font-semibold">{f.value}</dd>
              <dd className="text-xs text-muted">{f.note}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        {groups.map((g) => (
          <section key={g} className="card p-4" aria-labelledby={`g-${g}`}>
            <h2 id={`g-${g}`} className="mb-3 font-semibold">{g}</h2>
            <ul className="space-y-4">
              {view.tasks.filter((t) => t.group === g).map((t) => {
                const isDefault = t.current === t.defaultChoice;
                return (
                  <li key={t.id}>
                    <label htmlFor={`m-${t.id}`} className="block font-semibold">{t.label}</label>
                    <p className="text-xs text-muted">{t.what}</p>
                    <select
                      id={`m-${t.id}`}
                      className="mt-1.5 w-full"
                      value={isDefault ? "default" : t.current}
                      disabled={demo}
                      onChange={(e) => change(t, e.target.value)}
                    >
                      <option value="default">Default: {defaultLabel(t)}</option>
                      {t.options.filter((id) => id !== t.defaultChoice).map((id) => {
                        const c = choice(id);
                        if (!c) return null;
                        return (
                          <option key={id} value={id} disabled={!c.available}>
                            {c.label}{price(c)}{c.available ? "" : " (no key)"}
                          </option>
                        );
                      })}
                    </select>
                    {t.usingNow && (
                      <p className="mt-1 text-xs text-muted">
                        Using now: <span className="font-mono">{t.usingNow.model}</span>
                        {t.usingNow.via === "fallback" ? " (chosen model's key is missing)" : ""}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
