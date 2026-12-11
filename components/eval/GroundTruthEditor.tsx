"use client";
import { useState } from "react";
import type { GoldenCase } from "@/eval/golden/schema";
import { GOLDEN, applyOverride, openQuestions, type GoldenOverride } from "@/lib/eval/golden";

const toSec = (v: string): number | null => {
  const t = v.trim();
  if (!t) return null;
  const [a, b] = t.split(":");
  const n = b === undefined ? Number(a) : Number(a) * 60 + Number(b);
  return Number.isFinite(n) ? n : null;
};
const mmss = (s: number | null | undefined) => (s == null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
const keywordsOf = (text: string) => [...new Set(text.toLowerCase().match(/[a-z]{4,}/g) ?? [])].slice(0, 6);

/**
 * Ground-truth editor (§3.4): answer what's still unverified after watching each video. Saved as overrides
 * (the JSON files stay as written); "Download updated golden JSON" gives files to commit.
 */
export function GroundTruthEditor({ headers, overrides, onSaved }: { headers: Record<string, string>; golden: Array<GoldenCase & { openQuestions: string[] }>; overrides: Record<string, GoldenOverride>; onSaved: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const cases = GOLDEN.map((c) => ({ base: c, merged: applyOverride(c, overrides[c.id]) }));
  const open = cases.filter((x) => openQuestions(x.merged).length);

  const download = () => {
    const files = cases.map((x) => x.merged);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(files, null, 2)], { type: "application/json" }));
    a.download = "golden-updated.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <section className="card p-4" aria-labelledby="gt-h">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id="gt-h" className="font-display text-xl font-bold">Ground truth</h2>
        <p className="text-sm text-muted">{open.length ? `${open.length} case${open.length === 1 ? "" : "s"} still to verify after watching` : "All verified"}</p>
        <button className="btn btn-ghost btn-sm ml-auto" onClick={download}>Download updated golden JSON</button>
      </div>
      <ul className="mt-2 space-y-2">
        {cases.map(({ base, merged }) => {
          const q = openQuestions(merged);
          return (
            <li key={base.id} className="rounded-xl border border-border">
              <button className="flex w-full items-center gap-2 p-2 text-left text-sm" aria-expanded={openId === base.id} onClick={() => setOpenId(openId === base.id ? null : base.id)}>
                <b className="w-5">{base.slot}</b>
                <span className="flex-1 truncate">{merged.title}</span>
                <span className="text-xs text-muted">{q.length ? `to verify: ${q.join(", ")}` : "✓ verified"}</span>
              </button>
              {openId === base.id && <CaseForm base={base} saved={overrides[base.id] ?? {}} headers={headers} onSaved={onSaved} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CaseForm({ base, saved, headers, onSaved }: { base: GoldenCase; saved: GoldenOverride; headers: Record<string, string>; onSaved: () => void }) {
  const [o, setO] = useState<GoldenOverride>(saved);
  const [stepsText, setStepsText] = useState((saved.steps ?? []).map((s) => `${mmss(s.timestampSec)} ${s.text}`.trim()).join("\n"));
  const [state, setState] = useState("");
  const fields = new Set(base.verifyFields ?? []);
  const needUrl = fields.has("url") || (base.expectRefusal && !base.url);
  const timeSteps = base.steps.filter((s) => s.verify || s.timestampSec == null);
  const verifyIngs = base.ingredients.filter((g) => g.verify);
  const set = (p: Partial<GoldenOverride>) => setO((x) => ({ ...x, ...p }));

  const save = async () => {
    const value: GoldenOverride = { ...o };
    if (fields.has("steps")) {
      // One step per line, optional "m:ss" at the start: "0:42 Heat oil, add mustard seeds".
      value.steps = stepsText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const m = l.match(/^(\d+:\d{2})\s+(.*)$/);
          const text = m ? m[2] : l;
          return { text, keywords: keywordsOf(text), timestampSec: m ? toSec(m[1]) : null };
        });
    }
    setState("Saving…");
    const r = await fetch("/api/eval/results", { method: "PUT", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ kind: "override", caseId: base.id, value }) }).catch(() => null);
    setState(r?.ok ? "Saved ✓" : "Couldn't save. Try again.");
    if (r?.ok) onSaved();
  };

  return (
    <div className="space-y-3 border-t border-border p-3 text-sm">
      {needUrl && (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="grid gap-1">Video URL<input value={o.url ?? ""} onChange={(e) => set({ url: e.target.value.trim() })} placeholder="https://www.youtube.com/…" /></label>
          <label className="grid gap-1">Title<input value={o.title ?? ""} onChange={(e) => set({ title: e.target.value })} /></label>
        </div>
      )}
      {(fields.has("durationSec") || fields.has("uploadDate")) && (
        <div className="grid gap-2 sm:grid-cols-2">
          {fields.has("durationSec") && <label className="grid gap-1">Length (m:ss)<input defaultValue={mmss(o.durationSec)} onBlur={(e) => set({ durationSec: toSec(e.target.value) })} placeholder="4:35" /></label>}
          {fields.has("uploadDate") && <label className="grid gap-1">Upload date<input type="date" value={o.uploadDate ?? ""} onChange={(e) => set({ uploadDate: e.target.value || null })} /></label>}
        </div>
      )}
      {fields.has("steps") ? (
        <label className="grid gap-1">
          Steps, one per line (optional m:ss first)
          <textarea rows={8} value={stepsText} onChange={(e) => setStepsText(e.target.value)} placeholder={"0:42 Heat oil, add mustard seeds\n1:10 Add onions, fry till soft"} />
        </label>
      ) : timeSteps.length ? (
        <fieldset className="grid gap-1">
          <legend className="font-semibold">When each step starts (m:ss)</legend>
          {timeSteps.map((s) => (
            <label key={s.idx} className="flex items-center gap-2">
              <input className="w-20" defaultValue={mmss(o.stepTimestamps?.[String(s.idx)])} onBlur={(e) => set({ stepTimestamps: { ...o.stepTimestamps, [String(s.idx)]: toSec(e.target.value) } })} aria-label={`Step ${s.idx} start time`} />
              <span className="truncate">{s.idx}. {s.text}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {verifyIngs.length ? (
        <fieldset className="grid gap-1">
          <legend className="font-semibold">Ingredients to confirm</legend>
          {verifyIngs.map((g) => {
            const a = o.verifyAnswers?.[g.name] ?? { present: true, qty: g.qty, unit: g.unit };
            const put = (p: Partial<typeof a>) => set({ verifyAnswers: { ...o.verifyAnswers, [g.name]: { ...a, ...p } } });
            return (
              <div key={g.name} className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1"><input type="checkbox" checked={a.present} onChange={(e) => put({ present: e.target.checked })} /> {g.name} is in the video</label>
                <input className="w-20" value={a.qty ?? ""} onChange={(e) => put({ qty: e.target.value || null })} aria-label={`${g.name} amount`} placeholder="amount" />
                <input className="w-20" value={a.unit ?? ""} onChange={(e) => put({ unit: e.target.value || null })} aria-label={`${g.name} unit`} placeholder="unit" />
                {g.note ? <span className="text-xs text-muted">{g.note}</span> : null}
              </div>
            );
          })}
        </fieldset>
      ) : null}
      <label className="grid gap-1">Notes<input value={o.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} /></label>
      <div className="flex items-center gap-2">
        <button className="btn btn-primary btn-sm" onClick={() => void save()}>Save</button>
        <span role="status" className="text-xs">{state}</span>
      </div>
    </div>
  );
}
