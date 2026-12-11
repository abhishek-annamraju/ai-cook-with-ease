"use client";
import { useState } from "react";
import clsx from "clsx";
import { useHydrated } from "@/lib/client/useHydrated";
import { openDemoPay, usePlan } from "@/lib/client/plan";
import { CURRENCIES, PLANS, formatPrice, guessCurrency, lifetimePrice, priceOf, type Currency } from "@/lib/plans";
import { Nex } from "@/components/ui/Nex";
import { useProfile } from "@/lib/client/profile";
import { recommendedPlan } from "@/lib/personas";

const FAQ = [
  ["Can I cancel any time?", "Yes. Cancel from Settings in two taps; Pro stays until the end of the period you paid for. No calls, no forms."],
  ["Does it work with UPI Autopay?", "In India, yes: monthly and yearly plans can use UPI Autopay, and you approve each mandate in your UPI app. (This demo takes no payments.)"],
  ["What's free forever?", "Cook mode, step-by-step voice in your browser, hands-free commands and 10 recipe imports a month. Cooking never needs a plan."],
  ["Is the diet advice medical advice?", "No. Healthier versions and diet modes are cooking suggestions, not medical advice. Talk to a doctor or dietitian about your health."],
] as const;

/** Plans: calm, three cards, honest prices (no timers, no fake "was" prices). Demo: buttons open a no-payment sheet. */
export function Pricing() {
  const hydrated = useHydrated();
  const chosen = usePlan((s) => s.currency);
  const current = usePlan((s) => s.plan);
  const set = usePlan((s) => s.set);
  const [yearly, setYearly] = useState(false);
  const me = useProfile((s) => (s.current ? s.profiles[s.current] : null));
  // The plan that fits this cook's answers (who they cook for, what for); Pro when we don't know yet.
  const best = hydrated && me ? recommendedPlan(me.persona, me.uses) : "pro";
  const cur: Currency = chosen ?? (hydrated ? guessCurrency(Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.language) : "INR");

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-6 px-4 py-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-3">
          <Nex mood="happy" size={56} />
          <div>
            <h1 className="font-display text-3xl font-bold">Plans</h1>
            <p className="text-muted">nex stays free while you cook. Pro adds voices, planning and your cook&rsquo;s language.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Billing period" className="flex gap-1">
            <button className="chip !min-h-[36px] text-sm" aria-pressed={!yearly} onClick={() => setYearly(false)}>Monthly</button>
            <button className="chip !min-h-[36px] text-sm" aria-pressed={yearly} onClick={() => setYearly(true)}>Yearly</button>
          </div>
          <label className="flex items-center gap-1.5 text-sm">
            <span className="text-muted">Currency</span>
            <select value={cur} onChange={(e) => set({ currency: e.target.value as Currency })} className="!min-h-[36px] !py-1 text-sm">
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => {
          const price = priceOf(p.id, cur);
          const showYear = yearly && price?.year;
          const isCurrent = hydrated && current === p.id;
          return (
            <section
              key={p.id}
              aria-labelledby={`plan-${p.id}`}
              className={clsx("card flex flex-col gap-3 p-5", p.id === best && "border-2 border-primary shadow-lg")}
            >
              <div>
                <h2 id={`plan-${p.id}`} className="flex items-center gap-2 font-display text-2xl font-bold">
                  {p.name}
                  {p.id === best && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-bold text-primary">{me ? `Best for you, ${me.name.split(" ")[0]}` : "Best for most cooks"}</span>}
                </h2>
                <p className="text-muted">{p.tagline}</p>
              </div>
              <p className="font-display text-3xl font-bold" aria-live="polite">
                {price ? (showYear ? price.year : price.month) : formatPrice(0, cur)}
                <span className="text-base font-normal text-muted">{price ? (showYear ? " / year" : " / month") : " forever"}</span>
              </p>
              {price && showYear && price.yearSaving ? <p className="-mt-2 text-sm text-leaf">{price.yearSaving}% less than paying monthly</p> : null}
              {price && yearly && !price.year && <p className="-mt-2 text-sm text-muted">Monthly only</p>}
              <ul className="flex-1 space-y-1.5">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span aria-hidden className="text-leaf">✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              {p.id === "free" ? (
                <button className="btn btn-ghost" disabled={isCurrent} onClick={() => set({ plan: "free" })}>
                  {isCurrent ? "Your plan" : "Use Free"}
                </button>
              ) : (
                <button
                  className={clsx("btn", p.id === best ? "btn-primary" : "btn-ghost")}
                  disabled={isCurrent}
                  onClick={() => openDemoPay(`${p.name}, ${showYear ? `${price!.year} a year` : `${price!.month} a month`}`)}
                >
                  {isCurrent ? "Your plan (demo)" : `Choose ${p.name}`}
                </button>
              )}
            </section>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <button className="text-left underline" onClick={() => openDemoPay(`Pro for life, ${lifetimePrice(cur)} once`)}>
          Prefer to pay once? <b>Pro for life — {lifetimePrice(cur)}</b>
        </button>
        <button className="text-left underline" onClick={() => openDemoPay(`a year of Pro as a gift, ${priceOf("pro", "INR")!.year}`)}>
          🎁 Gift Pro to your parents in India — {priceOf("pro", "INR")!.year} a year
        </button>
      </div>

      <section aria-labelledby="faq-h" className="card divide-y divide-border px-5 py-1">
        <h2 id="faq-h" className="py-3 font-display text-xl font-bold">Questions</h2>
        {FAQ.map(([q, a]) => (
          <details key={q} className="py-2">
            <summary className="cursor-pointer font-semibold">{q}</summary>
            <p className="mt-1 text-muted">{a}</p>
          </details>
        ))}
      </section>

      <p className="text-xs text-muted">
        Demo: no payments are taken. Prices outside India and the US are rounded local equivalents. Sponsored content is always labelled, never appears while you cook, and can be turned off in Settings.
      </p>
    </div>
  );
}
