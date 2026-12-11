import { describe, expect, it } from "vitest";
import { formatPrice, guessCurrency, lifetimePrice, priceOf } from "./plans";
import { applianceTag, sponsoredSwapFor, storesFor } from "./sponsors";

describe("plans", () => {
  it("shows the spec's prices", () => {
    expect(priceOf("pro", "INR")).toMatchObject({ month: "₹149", year: "₹999" });
    expect(priceOf("pro", "USD")).toMatchObject({ month: "$3.99", year: "$29.99" });
    expect(priceOf("household", "INR")).toMatchObject({ month: "₹199", year: null });
    expect(lifetimePrice("INR")).toBe("₹3,999");
    expect(lifetimePrice("USD")).toBe("$49");
    expect(priceOf("free", "INR")).toBeNull();
    expect(formatPrice(0, "GBP")).toBe("£0");
  });
  it("yearly saving is real arithmetic, not a made-up discount", () => {
    expect(priceOf("pro", "INR")!.yearSaving).toBe(Math.round((1 - 999 / (149 * 12)) * 100));
  });
  it("guesses currency from the time zone and language", () => {
    expect(guessCurrency("Asia/Kolkata", "en-US")).toBe("INR");
    expect(guessCurrency("Europe/London", "en-GB")).toBe("GBP");
    expect(guessCurrency("America/Toronto", "en-CA")).toBe("CAD");
    expect(guessCurrency("America/New_York", "en-US")).toBe("USD");
    expect(guessCurrency("Asia/Dubai", "hi-IN")).toBe("INR");
  });
});

describe("sponsored placements (fictional brands)", () => {
  it("matches swaps and appliances, or nothing", () => {
    expect(sponsoredSwapFor("garam masala")?.brand).toBe("Saffron & Co.");
    expect(sponsoredSwapFor("onion")).toBeNull();
    expect(applianceTag(["pressure cooker", "kadhai"])?.brand).toBe("KitchenPro Cooker");
    expect(applianceTag(["spoon"])).toBeNull();
    expect(applianceTag(["pot", "strainer", "pan", "spatula"])?.brand).toBe("KitchenPro Pan");
    expect(sponsoredSwapFor("cheese")?.brand).toBe("Meadow Dairy");
  });
  it("offers regional store searches", () => {
    expect(storesFor("INR").map((s) => s.name)).toContain("Blinkit");
    expect(storesFor("GBP")[0].url("hing")).toContain("query=hing");
  });
});
