/**
 * Illustrative unit economics for the demo revenue view. Every input is an assumption the PM can change on the
 * call, except the AI cost per recipe, which comes from the real cost logs when available. All money in rupees.
 */
export interface Assumptions {
  activeCooks: number; // monthly active cooks
  importsPerCook: number; // new recipes imported per active cook per month
  proConversion: number; // share of actives on a paid plan (0..1)
  householdShare: number; // share of paid users on Household (0..1)
  proMonthly: number; // ₹ per Pro user per month (blended monthly/yearly)
  householdMonthly: number; // ₹ per Household per month
  getItClickRate: number; // share of actives who tap "Get it" in a month
  storeConversion: number; // share of those clicks that become an order
  basket: number; // ₹ average order
  commission: number; // affiliate commission (0..1)
  sponsoredPerCook: number; // sponsored impressions per *free* active per month (max 1 per screen keeps this low)
  cpm: number; // ₹ per 1,000 sponsored impressions
  cacheHitRate: number; // share of imports already in the recipe cache (same video imported before): no AI cost
  aiCostPerRecipe: number; // ₹ AI cost per imported recipe (parsing + its questions, versions, translation)
}

export const DEFAULT_ASSUMPTIONS: Omit<Assumptions, "aiCostPerRecipe"> = {
  activeCooks: 10000,
  importsPerCook: 4,
  proConversion: 0.03,
  householdShare: 0.15,
  proMonthly: 110,
  householdMonthly: 199,
  getItClickRate: 0.08,
  storeConversion: 0.1,
  basket: 600,
  commission: 0.03,
  sponsoredPerCook: 6,
  cpm: 150,
  cacheHitRate: 0.4,
};

export function unitEconomics(a: Assumptions) {
  const paid = Math.round(a.activeCooks * a.proConversion);
  const household = Math.round(paid * a.householdShare);
  const pro = paid - household;
  const free = a.activeCooks - paid;
  const imports = Math.round(a.activeCooks * a.importsPerCook);
  const affiliateClicks = Math.round(a.activeCooks * a.getItClickRate);
  const orders = affiliateClicks * a.storeConversion;
  const sponsoredImpressions = Math.round(free * a.sponsoredPerCook); // Pro: sponsored off by default
  const revenue = {
    subscriptions: pro * a.proMonthly + household * a.householdMonthly,
    affiliate: orders * a.basket * a.commission,
    sponsored: (sponsoredImpressions / 1000) * a.cpm,
  };
  const totalRevenue = revenue.subscriptions + revenue.affiliate + revenue.sponsored;
  // A video is read once and cached: only first imports of a video cost AI money.
  const aiCost = imports * (1 - a.cacheHitRate) * a.aiCostPerRecipe;
  return {
    funnel: { activeCooks: a.activeCooks, imports, paid, pro, household, affiliateClicks, sponsoredImpressions },
    revenue,
    totalRevenue,
    aiCost,
    grossMargin: totalRevenue > 0 ? (totalRevenue - aiCost) / totalRevenue : 0,
    revenuePerCook: totalRevenue / Math.max(1, a.activeCooks),
    aiCostPerCook: aiCost / Math.max(1, a.activeCooks),
    // The paid share at which subscriptions alone cover AI cost.
    breakEvenConversion: aiCost / Math.max(1, a.activeCooks * ((1 - a.householdShare) * a.proMonthly + a.householdShare * a.householdMonthly)),
  };
}
