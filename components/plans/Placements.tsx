"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useHydrated } from "@/lib/client/useHydrated";
import { openDemoPay, sponsoredOn, usePlan } from "@/lib/client/plan";
import { guessCurrency } from "@/lib/plans";
import { HEALTH_PARTNER, applianceTag, sponsoredSwapFor, storesFor } from "@/lib/sponsors";

/*
 * Revenue placements: quiet, labelled, outside cook mode only. Brands are fictional; stores are plain searches.
 */

const useCurrency = () => {
  const chosen = usePlan((s) => s.currency);
  const hydrated = useHydrated();
  return chosen ?? (hydrated ? guessCurrency(Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.language) : "INR");
};

/** "Get it" on an unticked ingredient → pick a store (search links). Partner links, no affiliation in this demo. */
export function GetItButton({ name, className }: { name: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const cur = useCurrency();
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label={`Get ${name}: choose a store`} title="Get it">
        🛒
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Get ${name}`} sheet>
        <p className="mb-2 text-sm text-muted">
          <span className="font-semibold text-foreground">Partner links</span> · opens a search in the store · No affiliation (demo)
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {storesFor(cur).map((s) => (
            <li key={s.name}>
              <a className="btn btn-ghost w-full justify-between" href={s.url(name)} target="_blank" rel="noopener noreferrer nofollow">
                {s.name} <span aria-hidden>↗</span>
                <span className="sr-only"> (partner link, opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}

/** One labelled brand card under nex's own swap advice: never first, at most one per recipe. */
export function SponsoredSwapCard({ recipeId, ingredientId, ingredientName }: { recipeId: string; ingredientId: string; ingredientName: string }) {
  const plan = usePlan();
  const hydrated = useHydrated();
  if (!hydrated || !sponsoredOn(plan)) return null;
  const s = sponsoredSwapFor(ingredientName);
  if (!s) return null;
  const key = `gk-spons-swap-${recipeId}`;
  const shownFor = sessionStorage.getItem(key);
  if (shownFor && shownFor !== ingredientId) return null; // already used this recipe's one sponsored swap
  sessionStorage.setItem(key, ingredientId);
  return (
    <aside className="mt-1 flex items-center gap-2 rounded-xl border border-border bg-surface/80 px-3 py-1.5 text-sm" aria-label="Sponsored">
      <span className="rounded bg-surface-2 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-muted">Sponsored</span>
      <span className="min-w-0">
        Try <b>{s.brand} {s.product}</b> <span className="text-muted">· {s.line}</span>
      </span>
    </aside>
  );
}

/** Recipe card footer: "Made easier with a pressure cooker · KitchenPro Cooker (sponsored)". */
export function ApplianceTag({ equipment }: { equipment: string[] }) {
  const plan = usePlan();
  const hydrated = useHydrated();
  const a = applianceTag(equipment);
  if (!hydrated || !a || !sponsoredOn(plan)) return null;
  return (
    <p className="text-center text-xs text-muted">
      Made easier with {a.what} · {a.brand} <span className="font-semibold">(sponsored)</span>
    </p>
  );
}

/** In a health / diet version: one soft partner card, with "not medical advice". */
export function HealthPartnerCard() {
  const plan = usePlan();
  const hydrated = useHydrated();
  if (!hydrated || !sponsoredOn(plan)) return null;
  return (
    <aside className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border bg-surface/70 px-3 py-2 text-sm" aria-label="Partner">
      <span className="rounded bg-surface-2 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-muted">Partner</span>
      <span className="min-w-0 flex-1">
        {HEALTH_PARTNER.line} at <b>{HEALTH_PARTNER.name}</b> <span className="text-muted">· not medical advice</span>
      </span>
      <button className="font-semibold text-primary underline" onClick={() => openDemoPay(`a dietitian chat with ${HEALTH_PARTNER.name} (a fictional partner)`)}>
        Book a chat
      </button>
    </aside>
  );
}

/** Prep → "Keep these ready": one labelled utensil suggestion matched to the list (the only sponsored item there). */
export function UtensilSponsor({ equipment }: { equipment: string[] }) {
  const plan = usePlan();
  const hydrated = useHydrated();
  const a = applianceTag(equipment);
  if (!hydrated || !a || !sponsoredOn(plan)) return null;
  return (
    <aside className="ml-12 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-border bg-surface/70 px-3 py-1.5 text-sm" aria-label="Sponsored">
      <span className="rounded bg-surface-2 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-muted">Sponsored</span>
      <span className="min-w-0 flex-1">
        <b>{a.brand}</b> <span className="text-muted">· {a.what}</span>
      </span>
      <button className="font-semibold text-primary underline" onClick={() => openDemoPay(`the ${a.brand} (a fictional sponsor)`)}>
        See it
      </button>
    </aside>
  );
}
