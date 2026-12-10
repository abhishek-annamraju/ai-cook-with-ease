"use client";
import { useState } from "react";
import clsx from "clsx";
import { useLibrary } from "@/lib/client/library";
import { formatTimestamp, youtubeAt } from "@/lib/youtube";
import { Dialog } from "@/components/ui/Dialog";
import { Qty, SOURCE_LABEL } from "./Qty";
import { VideoAt } from "./VideoEmbed";
import { Nex } from "@/components/ui/Nex";
import type { NexMood } from "@/lib/nex";
import type { QtySource } from "@/lib/types";

/** nex's face for where an amount came from. */
const SOURCE_MOOD: Record<QtySource, NexMood> = { creator_said: "ok", on_screen: "ok", converted: "explaining", estimated_vague: "pinch", ai_estimated: "unsure", unknown: "unsure" };
import type { Ingredient, Recipe } from "@/lib/types";

/** Small pieces shared by the recipe stages. */

export function TimeToTable({ t }: { t: Recipe["timeToTable"] }) {
  const active = (t?.prepMin ?? 0) + (t?.cookMin ?? 0);
  if (!t || (!active && !t.passiveMin)) return <p className="text-muted">Not said</p>;
  const est = t.source === "ai_estimated";
  return (
    <>
      <p className={clsx("text-lg font-bold leading-tight", est && "q-estimate inline-block")}>
        {active ? `${est ? "≈ " : ""}${active} min` : "—"}
        {est && <span className="sr-only"> (estimate)</span>}
      </p>
      {t.passiveMin ? <p className="text-xs text-muted">+ {t.passiveMin} min waiting</p> : null}
    </>
  );
}

/** Shows up to 3 notes; the rest behind "more". */
export function NotesList({ notes }: { notes: string[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? notes : notes.slice(0, 3);
  return (
    <>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
        {shown.map((w, i) => <li key={i}>{w}</li>)}
      </ul>
      {notes.length > 3 && (
        <button className="mt-1 text-sm font-semibold underline" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? "Less" : `+${notes.length - 3} more`}
        </button>
      )}
    </>
  );
}

export function SourceLegend() {
  return (
    <p className="flex w-fit flex-wrap gap-x-3 gap-y-1 text-sm" aria-label="Amount labels" data-tour="amount-legend">
      <span><span className="q-creator font-bold">✓</span> said</span>
      <span><span className="q-estimate font-bold">≈</span> guessed</span>
      <span><span className="q-unknown font-bold">?</span> not said</span>
      <span className="text-muted">· tap an amount for proof</span>
    </p>
  );
}

/** "Where did this amount come from?" — the words heard, the quote, a clip of that moment, and a way to fix it. */
export function EvidenceDialog({ ing, recipe, onClose }: { ing: Ingredient | null; recipe: Recipe; onClose: () => void }) {
  return (
    <Dialog open={Boolean(ing)} onClose={onClose} title={ing ? ing.nameEn : "Evidence"}>
      {ing && <EvidenceBody key={ing.id} ing={ing} recipe={recipe} />}
    </Dialog>
  );
}

function EvidenceBody({ ing, recipe }: { ing: Ingredient; recipe: Recipe }) {
  const [playing, setPlaying] = useState<number | null>(null);
  const s = SOURCE_LABEL[ing.source];
  const t = ing.evidence?.timestampSec;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <Nex mood={SOURCE_MOOD[ing.source]} seed={ing.id} size={56} />
        <p className="text-lg"><Qty ing={ing} /> — <span className="font-semibold">{s.label}.</span></p>
      </div>
      {ing.qtyRaw || ing.unitRaw ? <p>Heard/seen as: <q className="font-semibold">{[ing.qtyRaw, ing.unitRaw].filter(Boolean).join(" ")}</q></p> : null}
      {ing.evidence?.snippet && <blockquote className="rounded-xl border-l-4 border-haldi bg-surface-2 px-3 py-2 italic">&ldquo;{ing.evidence.snippet}&rdquo;</blockquote>}
      {ing.note && <p className="text-sm text-muted">{ing.note}</p>}
      {ing.grams != null && ing.unit !== "g" && <p className="text-sm text-muted">≈ {Math.round(ing.grams)} g</p>}
      <p className="text-sm text-muted">Confidence {Math.round(ing.confidence * 100)}%</p>
      {t != null && recipe.videoId && (
        playing != null ? (
          <VideoAt videoId={recipe.videoId} title={recipe.title} start={playing} />
        ) : (
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary btn-sm" onClick={() => setPlaying(t)}>▶ Play at {formatTimestamp(t)}</button>
            <a className="btn btn-ghost btn-sm" href={youtubeAt(recipe.videoId, t)} target="_blank" rel="noopener">Open on YouTube ↗</a>
          </div>
        )
      )}
      <CorrectionForm ing={ing} recipeId={recipe.id} />
    </div>
  );
}

export function CorrectionForm({ ing, recipeId }: { ing: Ingredient; recipeId: string }) {
  const [qty, setQty] = useState(ing.qtyRaw ?? "");
  const [unit, setUnit] = useState(ing.unitRaw ?? "");
  const [sent, setSent] = useState<string | null>(null);
  async function correct(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipeId, kind: "correction", correction: { ingredientId: ing.id, qtyRaw: qty, unitRaw: unit } }) });
    const j = await r.json().catch(() => ({}));
    setSent(r.ok ? (j.promoted ? "Thank you! Enough cooks agreed — the recipe is updated for everyone." : `Thank you! ${j.votes ?? 1} of ${j.needed ?? 3} cooks have suggested this.`) : "Couldn't send — try again later.");
  }
  return (
          <form onSubmit={correct} className="rounded-xl border border-border p-3">
            <p className="mb-2 font-semibold">Is this wrong? Tell me what the video says:</p>
            <div className="flex gap-2">
              <label className="sr-only" htmlFor="cq">Amount</label>
              <input id="cq" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="1½" className="!w-24" />
              <label className="sr-only" htmlFor="cu">Unit</label>
              <input id="cu" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="katori / tbsp / g" />
              <button className="btn btn-ghost btn-sm shrink-0" disabled={!qty && !unit}>Send</button>
            </div>
            {sent && <p className="mt-2 text-sm" role="status">{sent}</p>}
          </form>
  );
}

export function RenameDialog({ open, onClose, id, defaultName }: { open: boolean; onClose: () => void; id: string; defaultName: string }) {
  const lib = useLibrary();
  const [name, setName] = useState("");
  return (
    <Dialog open={open} onClose={onClose} title="Save to my recipes">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          lib.save(id, true);
          if (name.trim()) lib.rename(id, name);
          onClose();
        }}
        className="space-y-3"
      >
        <label htmlFor="rn" className="block font-semibold">What do you call it at home? <span className="font-normal text-muted">(optional)</span></label>
        <input id="rn" value={name} onChange={(e) => setName(e.target.value)} placeholder={`e.g. "Sunday dal", "Maa wala rajma" — or keep "${defaultName}"`} autoFocus />
        <p className="text-sm text-muted">You can find it later by this name, an ingredient, or a mood.</p>
        <button className="btn btn-primary w-full">Save</button>
      </form>
    </Dialog>
  );
}
