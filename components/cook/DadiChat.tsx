"use client";
import { useState } from "react";
import { Dadi, type DadiMood } from "@/components/ui/Dadi";
import { usePrefs } from "@/lib/client/prefs";
import type { Recipe } from "@/lib/types";

export interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

/** Ask Dadi anything about the step you're on. Nothing is stored. */
export async function askDadi(recipe: Recipe, stepIdx: number, messages: ChatMsg[]): Promise<{ reply: string; mood: DadiMood }> {
  const p = usePrefs.getState();
  try {
    const r = await fetch("/api/dadi", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ recipeId: recipe.id, recipe, stepIdx, messages, ageBand: p.ageBand, language: p.language, talkLess: p.talkLess }),
    });
    const j = await r.json().catch(() => ({}));
    return { reply: j.reply ?? j.error ?? "Hmm, I didn't catch that, beta.", mood: j.mood ?? "thinking" };
  } catch {
    return { reply: "No internet right now, beta. The step and quantities are still on your screen.", mood: "concerned" };
  }
}

export function DadiChat({ recipe, stepIdx, messages, busy, onSend }: { recipe: Recipe; stepIdx: number; messages: ChatMsg[]; busy: boolean; onSend: (q: string) => void }) {
  const [q, setQ] = useState("");
  const step = recipe.steps[stepIdx];
  const suggestions = [
    step?.doneness ? "How do I know it's done?" : "What should it look like now?",
    "Can I use something else instead?",
    "Which flame?",
  ];
  return (
    <div className="space-y-3">
      <ul className="max-h-[45vh] space-y-2 overflow-y-auto overscroll-contain" aria-live="polite">
        {messages.length === 0 && (
          <li className="flex items-start gap-2">
            <Dadi size={40} mood="listening" />
            <p className="rounded-2xl bg-surface-2 px-3 py-2">Ask me anything about step {stepIdx + 1}, beta.</p>
          </li>
        )}
        {messages.map((m, i) =>
          m.role === "assistant" ? (
            <li key={i} className="flex items-start gap-2">
              <Dadi size={40} mood="happy" />
              <p className="rounded-2xl bg-surface-2 px-3 py-2">{m.content}</p>
            </li>
          ) : (
            <li key={i} className="ml-10 rounded-2xl bg-primary-soft px-3 py-2 text-right">{m.content}</li>
          ),
        )}
        {busy && (
          <li className="flex items-center gap-2 text-muted">
            <Dadi size={40} mood="thinking" /> Thinking…
          </li>
        )}
      </ul>
      <div className="flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <button key={s} type="button" className="chip" disabled={busy} onClick={() => onSend(s)}>
            {s}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) onSend(q.trim());
          setQ("");
        }}
      >
        <label className="sr-only" htmlFor="dadi-q">Your question</label>
        <input id="dadi-q" className="min-w-0 flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type your question…" maxLength={500} autoComplete="off" />
        <button className="btn btn-primary" disabled={busy || !q.trim()}>Ask</button>
      </form>
    </div>
  );
}
