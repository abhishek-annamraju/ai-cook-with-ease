"use client";
import Link from "next/link";
import { Dialog } from "@/components/ui/Dialog";
import { usePlan } from "@/lib/client/plan";
import { PLANS } from "@/lib/plans";

/**
 * The two plan sheets, mounted once: "Demo — payments not enabled" (every buy button) and the Pro sheet
 * (only when a Pro feature is tapped or a free limit is passed; once per session; always dismissible).
 */
export function PlanSheets() {
  const sheet = usePlan((s) => s.sheet);
  const plan = usePlan((s) => s.plan);
  const set = usePlan((s) => s.set);
  const close = () => set({ sheet: null });
  const pro = PLANS.find((p) => p.id === "pro")!;
  return (
    <>
      <Dialog open={sheet?.kind === "upsell"} onClose={close} title="nex Pro" sheet>
        {sheet?.kind === "upsell" && (
          <div className="space-y-3">
            <p>{sheet.reason}</p>
            <p className="text-muted">Cooking stays free. Pro adds:</p>
            <ul className="space-y-1">
              {pro.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <span aria-hidden className="text-leaf">✓</span> {f}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link href="/pricing" className="btn btn-primary" onClick={close}>
                See plans
              </Link>
              <button className="btn btn-ghost" onClick={close}>
                Not now
              </button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog open={sheet?.kind === "demoPay"} onClose={close} title="Demo — payments not enabled" sheet>
        {sheet?.kind === "demoPay" && (
          <div className="space-y-3">
            <p>
              This is a demo, so there&rsquo;s no checkout and nothing is charged for <b>{sheet.what}</b>.
            </p>
            <p className="text-sm text-muted">In the real app this would open UPI Autopay or a card form, and you could cancel any time.</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {plan === "free" ? (
                <button className="btn btn-primary" onClick={() => set({ plan: "pro", sheet: null })}>
                  Preview Pro (demo)
                </button>
              ) : (
                <button className="btn btn-ghost" onClick={() => set({ plan: "free", sheet: null })}>
                  Back to Free (demo)
                </button>
              )}
              <button className="btn btn-ghost" onClick={close}>
                Close
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
