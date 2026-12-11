"use client";
import type { SpeechDoc } from "@/lib/eval/report";

/** Speech tests (§5): filled in by eval part 7. */
export function SpeechPanel({ speech }: { headers: Record<string, string>; speech: SpeechDoc | null; onSaved: (s: SpeechDoc) => void }) {
  return (
    <section className="card p-4" aria-labelledby="speech-h">
      <h2 id="speech-h" className="font-display text-xl font-bold">Speech</h2>
      <p className="text-sm text-muted">{speech ? `Last run ${speech.ranAt.slice(0, 16).replace("T", " ")}` : "Not run yet."}</p>
    </section>
  );
}
