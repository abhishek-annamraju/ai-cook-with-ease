"use client";
import { useState } from "react";
import { RESCUE_PROBLEMS } from "@/lib/ai/prompts/nex_persona";
import { Nex, NexSays, type NexMood } from "@/components/ui/Nex";
import { RESCUE_MOOD } from "@/lib/nex";
import type { Recipe } from "@/lib/types";

interface Fix {
  diagnosis: string;
  fixes: Array<{ title: string; how: string }>;
  comfort: string;
  stopNow: string | null;
  offline?: boolean;
}

/** "Something went wrong" — pick the problem, get calm, specific fixes. Safety first ("turn off the flame"). */
export function Rescue({ recipe, stepIdx, onSpeak }: { recipe: Recipe; stepIdx: number; onSpeak: (t: string, mood: NexMood) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [fix, setFix] = useState<Fix | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const mood: NexMood = (problem && RESCUE_MOOD[problem]) || "worried";

  async function ask(problem: string) {
    setProblem(problem);
    setBusy(problem);
    setError(null);
    setFix(null);
    try {
      const r = await fetch("/api/rescue", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ problem, detail, recipeId: recipe.id, recipe, stepIdx }),
      });
      const j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error ?? "failed");
      setFix(j);
      onSpeak([j.stopNow, j.diagnosis, j.fixes?.[0] ? `${j.fixes[0].title}. ${j.fixes[0].how}` : "", j.comfort].filter(Boolean).join(" "), j.stopNow ? "alarm" : RESCUE_MOOD[problem] ?? "worried");
    } catch {
      setError("I couldn't reach my notes. First, lower the flame — then tell me again.");
    } finally {
      setBusy(null);
    }
  }

  if (fix) {
    return (
      <div className="space-y-3" aria-live="polite">
        {fix.stopNow && <p className="rounded-xl border-2 border-chilli bg-chilli-soft p-3 font-bold text-chilli">⚠️ {fix.stopNow}</p>}
        <NexSays mood={fix.stopNow ? "alarm" : mood} seed={problem ?? ""} size={72}>
          <p className="font-bold">{fix.diagnosis}</p>
        </NexSays>
        <ol className="space-y-2">
          {fix.fixes.map((f, i) => (
            <li key={i} className="card p-3">
              <p className="font-bold">{i + 1}. {f.title}</p>
              <p>{f.how}</p>
            </li>
          ))}
        </ol>
        <div className="flex items-center gap-3">
          <Nex mood="cheer" seed={problem ?? ""} size={52} />
          <p className="italic text-muted">{fix.comfort}</p>
        </div>
        {fix.offline && <p className="text-xs text-muted">Quick first-aid from nex&rsquo;s notebook (offline).</p>}
        <button className="btn btn-ghost w-full" onClick={() => setFix(null)}>Something else</button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <NexSays mood={busy ? mood : "cheer"} seed={busy ?? 0} size={64}>
        <p>What happened? Don&rsquo;t worry — most things can be saved.</p>
      </NexSays>
      <div className="grid grid-cols-2 gap-2">
        {Object.entries(RESCUE_PROBLEMS).map(([id, label]) => (
          <button key={id} className="btn btn-ghost !justify-start !rounded-xl text-left text-sm" disabled={!!busy} onClick={() => ask(id)} aria-busy={busy === id}>
            {busy === id ? "…" : label}
          </button>
        ))}
      </div>
      <label className="block text-sm font-semibold" htmlFor="rescue-detail">Or describe it</label>
      <div className="flex gap-2">
        <input id="rescue-detail" className="min-w-0 flex-1" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="e.g. the dough is too sticky" maxLength={400} />
        <button className="btn btn-primary" disabled={!!busy || !detail.trim()} onClick={() => ask("other")}>Help</button>
      </div>
      {error && <p role="alert" className="font-semibold text-chilli">{error}</p>}
    </div>
  );
}
