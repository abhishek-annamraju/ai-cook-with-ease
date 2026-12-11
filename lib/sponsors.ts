/**
 * Demo revenue placements. Every brand here is FICTIONAL (no real partnership is implied). Real grocery stores
 * appear only as plain search links, marked "No affiliation (demo)". Nothing here is ever shown in cook mode or
 * the helper view, and at most one sponsored element is visible per screen.
 */
import type { Currency } from "@/lib/plans";

export interface SponsoredSwap {
  brand: string;
  product: string;
  line: string;
}

const SWAPS: Array<{ match: RegExp } & SponsoredSwap> = [
  { match: /garam masala/i, brand: "Saffron & Co.", product: "Garam Masala", line: "Small-batch, roasted whole spices." },
  { match: /kashmiri|red chil+i powder|chil+i powder|lal mirch/i, brand: "Saffron & Co.", product: "Kashmiri Chilli", line: "Deep colour, gentle heat." },
  { match: /turmeric|haldi/i, brand: "Saffron & Co.", product: "Lakadong Turmeric", line: "Bright and earthy." },
  { match: /\bghee\b/i, brand: "Golden Churn", product: "Desi Ghee", line: "Slow-cooked, grainy ghee." },
  { match: /mustard oil|sarson/i, brand: "Tadka Gold", product: "Kachi Ghani Mustard Oil", line: "Cold-pressed." },
  { match: /\batta\b|wheat flour/i, brand: "Hearth Mills", product: "Chakki Atta", line: "Stone-ground whole wheat." },
  { match: /asafoetida|\bhing\b/i, brand: "Saffron & Co.", product: "Compounded Hing", line: "A pinch goes far." },
  { match: /pasta|penne|macaroni/i, brand: "Casa Grano", product: "Durum Penne", line: "Bronze-cut, holds sauce." },
];

/** A labelled brand suggestion for an ingredient the cook is swapping out (at most one per recipe). */
export function sponsoredSwapFor(ingredientName: string): SponsoredSwap | null {
  const hit = SWAPS.find((s) => s.match.test(ingredientName));
  return hit ? { brand: hit.brand, product: hit.product, line: hit.line } : null;
}

const APPLIANCES: Array<{ match: RegExp; what: string; brand: string }> = [
  { match: /air ?fryer/i, what: "an air fryer", brand: "KitchenPro Air Fryer" },
  { match: /pressure cooker|\bcooker\b/i, what: "a pressure cooker", brand: "KitchenPro Cooker" },
  { match: /mixer|grinder|blender/i, what: "a mixer grinder", brand: "BlendMate Mixer" },
  { match: /\btawa\b|griddle/i, what: "a cast-iron tawa", brand: "IronLeaf Tawa" },
  { match: /kadhai|kadai|wok/i, what: "a kadhai", brand: "IronLeaf Kadhai" },
  { match: /\boven\b/i, what: "an oven", brand: "KitchenPro Oven" },
];

/** "Made easier with a pressure cooker · KitchenPro Cooker (sponsored)", from the recipe's equipment list. */
export function applianceTag(equipment: string[]): { what: string; brand: string } | null {
  for (const a of APPLIANCES) if (equipment.some((e) => a.match.test(e))) return { what: a.what, brand: a.brand };
  return null;
}

export const HEALTH_PARTNER = { name: "NutriCircle", line: "Talk to a dietitian" } as const;
/** Versions that count as a health / diet mode (where the dietitian card may appear). */
export const HEALTH_MODES = ["healthier", "less_oil"] as const;

/** Grocery search links by region (plain searches, no affiliation; demo). */
export function storesFor(currency: Currency): Array<{ name: string; url: (q: string) => string }> {
  const e = encodeURIComponent;
  if (currency === "INR")
    return [
      { name: "Blinkit", url: (q) => `https://blinkit.com/s/?q=${e(q)}` },
      { name: "Zepto", url: (q) => `https://www.zeptonow.com/search?query=${e(q)}` },
      { name: "Swiggy Instamart", url: (q) => `https://www.swiggy.com/instamart/search?query=${e(q)}` },
      { name: "BigBasket", url: (q) => `https://www.bigbasket.com/ps/?q=${e(q)}` },
    ];
  if (currency === "GBP")
    return [
      { name: "Tesco", url: (q) => `https://www.tesco.com/groceries/en-GB/search?query=${e(q)}` },
      { name: "Sainsbury's", url: (q) => `https://www.sainsburys.co.uk/gol-ui/SearchResults/${e(q)}` },
      { name: "Amazon UK", url: (q) => `https://www.amazon.co.uk/s?k=${e(q)}` },
    ];
  if (currency === "CAD")
    return [
      { name: "Walmart Canada", url: (q) => `https://www.walmart.ca/search?q=${e(q)}` },
      { name: "Instacart", url: (q) => `https://www.instacart.ca/store/s?k=${e(q)}` },
      { name: "Amazon.ca", url: (q) => `https://www.amazon.ca/s?k=${e(q)}` },
    ];
  return [
    { name: "Walmart", url: (q) => `https://www.walmart.com/search?q=${e(q)}` },
    { name: "Instacart", url: (q) => `https://www.instacart.com/store/s?k=${e(q)}` },
    { name: "Amazon", url: (q) => `https://www.amazon.com/s?k=${e(q)}` },
  ];
}
