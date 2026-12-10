"use client";
import { useState } from "react";
import { Nex, type NexMood } from "@/components/ui/Nex";
import { usePrefs } from "@/lib/client/prefs";
import type { Recipe } from "@/lib/types";

export interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  mood?: NexMood; // nex's face for this reply
}

/** Ask nex anything about the step you're on. Nothing is stored. */
export async function askNex(recipe: Recipe, stepIdx: number, messages: ChatMsg[], channel: "voice" | "text" = "text"): Promise<{ reply: string; mood: NexMood }> {
  const p = usePrefs.getState();
  try {
    const r = await fetch("/api/nex", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ recipeId: recipe.id, recipe, stepIdx, messages: messages.map(({ role, content }) => ({ role, content })), ageBand: p.ageBand, language: p.language, talkLess: p.talkLess, channel }),
    });
    const j = await r.json().catch(() => ({}));
    return { reply: j.reply ?? j.error ?? "Hmm, I didn't catch that.", mood: j.mood ?? "thinking" };
  } catch {
    return { reply: "No internet right now. The step and quantities are still on your screen.", mood: "confused" };
  }
}

export function NexChat({ recipe, stepIdx, messages, busy, onSend }: { recipe: Recipe; stepIdx: number; messages: ChatMsg[]; busy: boolean; onSend: (q: string) => void }) {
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
            <Nex size={52} mood="hello" seed={stepIdx} />
            <p className="rounded-2xl bg-surface-2 px-3 py-2">Ask me anything about step {stepIdx + 1}.</p>
          </li>
        )}
        {messages.map((m, i) =>
          m.role === "assistant" ? (
            <li key={i} className="flex items-start gap-2">
              <Nex size={52} mood={m.mood ?? "happy"} seed={i} />
              <p className="rounded-2xl bg-surface-2 px-3 py-2">{m.content}</p>
            </li>
          ) : (
            <li key={i} className="ml-10 rounded-2xl bg-primary-soft px-3 py-2 text-right">{m.content}</li>
          ),
        )}
        {busy && (
          <li className="flex items-center gap-2 text-muted">
            <Nex size={52} mood="thinking" seed={messages.length} /> Thinking…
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
        <label className="sr-only" htmlFor="nex-q">Your question</label>
        <input id="nex-q" className="min-w-0 flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type your question…" maxLength={500} autoComplete="off" />
        <button className="btn btn-primary" disabled={busy || !q.trim()}>Ask</button>
      </form>
    </div>
  );
}
