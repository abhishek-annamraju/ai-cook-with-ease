/**
 * Plans and prices for the pricing page. DEMO ONLY: there is no payment integration and no checkout.
 * Prices outside India/US are rounded local equivalents, marked as demo prices on the page.
 */
export type Currency = "INR" | "USD" | "GBP" | "CAD";
export type PlanId = "free" | "pro" | "household";

export const CURRENCIES: Currency[] = ["INR", "USD", "GBP", "CAD"];
const SYMBOL: Record<Currency, string> = { INR: "₹", USD: "$", GBP: "£", CAD: "C$" };

/** Monthly / yearly price per currency (null = no yearly option). */
const PRICES: Record<Exclude<PlanId, "free">, Record<Currency, { month: number; year: number | null }>> = {
  pro: { INR: { month: 149, year: 999 }, USD: { month: 3.99, year: 29.99 }, GBP: { month: 3.49, year: 24.99 }, CAD: { month: 4.99, year: 37.99 } },
  household: { INR: { month: 199, year: null }, USD: { month: 5.49, year: null }, GBP: { month: 4.49, year: null }, CAD: { month: 6.99, year: null } },
};
const LIFETIME: Record<Currency, number> = { INR: 3999, USD: 49, GBP: 39, CAD: 64 };

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  features: string[];
  highlight?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    tagline: "Everything you need to cook along.",
    features: ["Unlimited cook mode", "10 recipe imports a month", "Browser voice", "1 nex persona style"],
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "More voices, planning and diet modes.",
    highlight: true,
    features: ["Unlimited imports", "Premium regional voices", "Healthy-for-less and diet modes", "Festival planner", "Offline recipes"],
  },
  {
    id: "household",
    name: "Household",
    tagline: "Pro for you and the person who cooks with you.",
    features: ["Everything in Pro", "“Cook for my cook”: 2 seats (owner + helper)", "Your helper's language voice"],
  },
];

export const FREE_IMPORTS_PER_MONTH = 10;

/** "₹149", "$3.99", "C$37.99" (whole rupees; two decimals elsewhere unless whole). */
export function formatPrice(amount: number, c: Currency): string {
  const n = c === "INR" ? Math.round(amount).toLocaleString("en-IN") : Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  return `${SYMBOL[c]}${n}`;
}

export function priceOf(plan: PlanId, c: Currency): { month: string; year: string | null; yearSaving: number | null } | null {
  if (plan === "free") return null;
  const p = PRICES[plan][c];
  // Saving shown is the real arithmetic against 12 monthly payments — never an invented "was" price.
  const saving = p.year ? Math.round((1 - p.year / (p.month * 12)) * 100) : null;
  return { month: formatPrice(p.month, c), year: p.year ? formatPrice(p.year, c) : null, yearSaving: saving };
}

export const lifetimePrice = (c: Currency) => formatPrice(LIFETIME[c], c);

/** The cook's likely currency from the browser's time zone, then its language (no location lookup). */
export function guessCurrency(timeZone: string | undefined, locale: string | undefined): Currency {
  const tz = timeZone ?? "";
  const lc = (locale ?? "").toLowerCase();
  if (/^Asia\/(Kolkata|Calcutta)$/.test(tz) || lc.endsWith("-in")) return "INR";
  if (tz === "Europe/London" || lc === "en-gb") return "GBP";
  if (/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Montreal)$/.test(tz) || lc.endsWith("-ca")) return "CAD";
  return "USD";
}
