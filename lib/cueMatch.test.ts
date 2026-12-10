import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { PHOTO_CUES } from "./cueCatalog";
import { chopPhotoCue, matchPhotoCue, prepPhotoCue, stepPhotoCue } from "./cueMatch";

const label = (c: { label: string } | null) => c?.label ?? null;

describe("photo cue catalogue", () => {
  it("every cue has a picture and a unique id", () => {
    const ids = PHOTO_CUES.map((c) => c[0]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(existsSync(`public/cues/${id}.webp`), id).toBe(true);
  });
});

describe("picking the photo for a step", () => {
  it("Indian steps, in English and Hinglish", () => {
    expect(label(stepPhotoCue({ text: "Heat ghee in a small pan and add jeera and hing.", doneness: "Jeera splutters", hint: "Seeds splutter and crackle in hot oil" }))).toBe("Cumin sizzles");
    expect(label(stepPhotoCue({ text: "Add onion and tomato and cook until the oil separates.", doneness: "Oil shines at the edges" }))).toBe("Oil separates");
    expect(label(stepPhotoCue({ text: "Add 2 finely chopped onions and bhuno until golden.", doneness: "Onions turn golden brown" }))).toBe("Onions golden");
    expect(label(stepPhotoCue({ text: "Add 1 chammach adrak lehsun ka paste.", doneness: "The paste cooks and its raw smell fades." }))).toBe("Ginger-garlic cooked");
    expect(label(stepPhotoCue({ text: "Pressure cook the dal with 3 cups water for 3 whistles", doneness: "Dal is soft and mashes easily" }))).toBe("Dal pressure-cooked");
    expect(label(stepPhotoCue({ text: "Heat oil and fry the peanuts until crunchy.", doneness: "Peanuts turn golden and crackle" }))).toBe("Toasted nuts");
    expect(label(stepPhotoCue({ text: "Add 1 cup milk and let it rise 2 to 3 times." }))).toBe("Milk boiled");
  });

  it("other cuisines", () => {
    expect(label(matchPhotoCue({ text: "Cook the spaghetti until al dente." }))).toMatch(/al dente/i);
    expect(label(matchPhotoCue({ text: "Whisk egg whites until stiff peaks form." }))).toBe("Meringue – stiff peaks");
    expect(label(matchPhotoCue({ text: "Let the dough rise until doubled." }))).toBe("Dough proofed");
    expect(label(matchPhotoCue({ text: "Fry the prawns until pink." }))).toBe("Prawns cooking");
  });

  it("shows nothing (the animated drawing) rather than a wrong photo", () => {
    expect(stepPhotoCue({ text: "Soak the rajma overnight.", hint: "Cover and let it rest" })).toBeNull();
    expect(stepPhotoCue({ text: "Finish with garam masala and kasuri methi.", doneness: "The flavour is fragrant" })).toBeNull();
    expect(stepPhotoCue({ text: "Strain and serve hot." })).toBeNull();
  });
});

describe("prep photos", () => {
  it("chopping items show the cut", () => {
    expect(label(chopPhotoCue("pyaaz — bareek kati hui"))).toBe("Onion minced");
    expect(label(chopPhotoCue("lehsun — chopped"))).toBe("Garlic chopped");
    expect(label(chopPhotoCue("coriander — chopped"))).toBe("Coriander chopped");
  });
  it("spices and the tadka line-up", () => {
    expect(label(prepPhotoCue({ kind: "measure", title: "Measure the spices", items: [] }))).toBe("Ground spices");
    expect(label(prepPhotoCue({ kind: "arrange", title: "Line up the tadka", items: [] }))).toBe("Whole spices");
    expect(prepPhotoCue({ kind: "equipment", title: "Keep these ready", items: [] })).toBeNull();
  });
});
