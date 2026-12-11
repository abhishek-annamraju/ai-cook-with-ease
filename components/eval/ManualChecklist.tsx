"use client";
import { useState } from "react";
import { MANUAL_CHECKS } from "@/lib/eval/checklist";

/** Manual on-device checklist (§5.3): ticked by a person on a real phone, saved with the results. */
export function ManualChecklist({ headers, value, onSaved }: { headers: Record<string, string>; value: Record<string, boolean>; onSaved: (v: Record<string, boolean>) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const done = MANUAL_CHECKS.filter((c) => value[c.id]).length;

  const toggle = async (id: string, on: boolean) => {
    const next = { ...value, [id]: on };
    onSaved(next); // show it at once; roll back if the save fails
    setSaving(true);
    setError("");
    const r = await fetch("/api/eval/results", { method: "PUT", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ kind: "checklist", value: next }) }).catch(() => null);
    setSaving(false);
    if (!r?.ok) {
      onSaved(value);
      setError("Couldn't save. Try again.");
    }
  };

  return (
    <section className="card p-4" aria-labelledby="manual-h">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id="manual-h" className="font-display text-xl font-bold">On a real phone</h2>
        <p className="text-sm text-muted">
          {done}/{MANUAL_CHECKS.length} checked · Android Chrome{saving ? " · saving…" : ""}
        </p>
      </div>
      {error ? <p role="alert" className="text-sm font-bold text-chilli">⚠ {error}</p> : null}
      <ul className="mt-2 space-y-1">
        {MANUAL_CHECKS.map((c) => (
          <li key={c.id}>
            <label className="flex cursor-pointer items-start gap-2 rounded-lg p-1 text-sm hover:bg-surface-2">
              <input type="checkbox" className="mt-1 h-4 w-4" checked={Boolean(value[c.id])} onChange={(e) => void toggle(c.id, e.target.checked)} />
              <span>
                {c.text}
                {c.ios ? <span className="block text-xs text-muted">iOS: {c.ios}</span> : null}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
