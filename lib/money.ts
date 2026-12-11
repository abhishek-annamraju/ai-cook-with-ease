/** Costs are tracked in US dollars (what the AI providers bill) and shown in rupees. */
export const USD_TO_INR = Number(process.env.NEXT_PUBLIC_USD_TO_INR) || 92.38; // 1 USD = ₹92.38 (Dec 2026)

/** ₹ amount for a dollar cost; tiny per-call costs keep enough decimals to be readable (₹0.0046). */
export function inr(usd: number): string {
  const r = usd * USD_TO_INR;
  if (r === 0) return "₹0";
  if (r < 0.1) return `₹${r.toFixed(4)}`;
  if (r < 10) return `₹${r.toFixed(2)}`;
  return `₹${r.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
