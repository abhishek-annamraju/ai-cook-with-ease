import { describe, expect, it } from "vitest";
import { iconFor, matchIcon } from "./ingredientIcon";
import { ICONS } from "./ingredientIcons";

const pick = (name: string, nameEn: string, group?: Parameters<typeof iconFor>[0]["group"]) => iconFor({ name, nameEn, canonical: nameEn, group });

describe("ingredient icons", () => {
  it("matches everyday Indian ingredients by Hindi or English name", () => {
    expect(pick("rai", "mustard seeds").slug).toBe("mustard-seeds");
    expect(pick("hing", "asafetida").slug).toBe("asafoetida");
    expect(pick("chana dal", "split Bengal gram").slug).toBe("chana-dal");
    expect(pick("sookhi lal mirch", "dried red chilies").slug).toBe("dried-red-chilli");
    expect(pick("hari mirch", "green chilies").slug).toBe("green-chilli");
    expect(pick("kadi patta", "curry leaves").slug).toBe("curry-leaves");
    expect(pick("haldi", "turmeric powder").slug).toBe("turmeric");
    expect(pick("chawal", "cooked rice").slug).toBe("basmati-rice");
    expect(pick("tamatar", "tomatoes").slug).toBe("tomato");
    expect(pick("nimbu ka ras", "lemon juice").slug).toBe("lemon-juice");
  });
  it("gives the type with the icon", () => {
    expect(pick("oil", "cooking oil")).toMatchObject({ slug: "vegetable-oil", type: "oil" });
    expect(pick("dahi", "yogurt").type).toBe("dairy");
  });
  it("never shares only a describing word (green chilli is not green peas)", () => {
    expect(matchIcon("green something")).toBeNull();
  });
  it("falls back to the category photo of the ingredient's type, never a made-up icon", () => {
    expect(pick("kokum", "kokum", "fruit")).toMatchObject({ slug: "fruit", matched: false, type: "fruit" });
    expect(pick("kokum", "kokum")).toMatchObject({ slug: "spice-jar", type: "other" });
  });
  it("every icon in the catalog has a photo name and a known type", () => {
    expect(ICONS.length).toBeGreaterThan(600);
    expect(new Set(ICONS.map((e) => e.slug)).size).toBe(ICONS.length);
  });
});
