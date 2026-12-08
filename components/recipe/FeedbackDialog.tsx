"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import type { Recipe } from "@/lib/types";

const KINDS = [
  ["wrong_quantity", "A quantity is wrong"],
  ["missing_ingredient", "An ingredient is missing"],
  ["wrong_step", "A step is wrong or missing"],
  ["not_a_recipe", "This isn't a recipe"],
  ["other", "Something else"],
] as const;

export function FeedbackDialog({ open, onClose, recipe }: { open: boolean; onClose: () => void; recipe: Recipe }) {
  const [kind, setKind] = useState<string>("wrong_quantity");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const r = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipeId: recipe.id, kind, message }) }).catch(() => null);
    setState(r?.ok ? "done" : "error");
  }
  return (
    <Dialog open={open} onClose={() => { onClose(); setState("idle"); setMessage(""); }} title="What's wrong?">
      {state === "done" ? (
        <div className="space-y-3">
          <p>Thank you, beta! This helps me get better. 🙏</p>
          <p className="text-sm text-muted">Tip: tap any amount on the card to correct it directly.</p>
        </div>
      ) : (
        <form onSubmit={send} className="space-y-3">
          <fieldset className="grid gap-2">
            <legend className="sr-only">Problem</legend>
            {KINDS.map(([id, label]) => (
              <label key={id} className="flex min-h-[44px] items-center gap-2 rounded-xl border border-border px-3 has-[:checked]:border-foreground has-[:checked]:bg-surface-2">
                <input type="radio" name="kind" className="!min-h-0 !w-5 h-5" checked={kind === id} onChange={() => setKind(id)} />
                {label}
              </label>
            ))}
          </fieldset>
          <label htmlFor="fb" className="block font-semibold">Details <span className="font-normal text-muted">(optional)</span></label>
          <textarea id="fb" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. at 3:20 she says 2 cups water, not 3" />
          {state === "error" && <p role="alert" className="text-chilli">Couldn&rsquo;t send. Please try again.</p>}
          <button className="btn btn-primary w-full" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send"}</button>
        </form>
      )}
    </Dialog>
  );
}
