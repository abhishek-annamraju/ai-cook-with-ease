"use client";
import { useState } from "react";

export function TakedownForm() {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("busy");
    setError(null);
    try {
      const r = await fetch("/api/takedown", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: f.get("url"), contact: f.get("contact"), reason: f.get("reason") }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Something went wrong.");
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setState("idle");
    }
  }

  if (state === "done") return <p role="status" className="card p-4 font-semibold text-leaf">Done — that recipe is hidden. Thank you for letting us know.</p>;
  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <div>
        <label htmlFor="url" className="mb-1 block font-semibold">Link to your video or page</label>
        <input id="url" name="url" type="url" required className="w-full" placeholder="https://www.youtube.com/watch?v=…" aria-describedby={error ? "td-err" : undefined} />
      </div>
      <div>
        <label htmlFor="contact" className="mb-1 block font-semibold">How can we reach you?</label>
        <input id="contact" name="contact" required className="w-full" placeholder="Email or channel handle" autoComplete="email" />
      </div>
      <div>
        <label htmlFor="reason" className="mb-1 block font-semibold">Anything else? <span className="font-normal text-muted">(optional)</span></label>
        <textarea id="reason" name="reason" rows={3} className="w-full" />
      </div>
      {error && <p id="td-err" role="alert" className="font-semibold text-chilli">{error}</p>}
      <button className="btn btn-primary" disabled={state === "busy"}>{state === "busy" ? "Sending…" : "Remove my recipe"}</button>
    </form>
  );
}
