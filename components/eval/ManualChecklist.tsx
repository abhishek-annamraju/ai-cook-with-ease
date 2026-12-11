"use client";

/** Manual on-device checklist (§5.3): filled in by eval part 9. */
export function ManualChecklist({ value }: { headers: Record<string, string>; value: Record<string, boolean>; onSaved: (v: Record<string, boolean>) => void }) {
  return (
    <section className="card p-4" aria-labelledby="manual-h">
      <h2 id="manual-h" className="font-display text-xl font-bold">Manual checklist</h2>
      <p className="text-sm text-muted">{Object.values(value).filter(Boolean).length} ticked.</p>
    </section>
  );
}
