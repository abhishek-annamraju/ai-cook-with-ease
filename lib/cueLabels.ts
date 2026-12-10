import type { VisualCueId } from "./types";

/** Captions of the animated cue drawings (components/cook/VisualCue.tsx); also a hint for picking a photo cue. */
export const CUE_LABEL: Record<Exclude<VisualCueId, "none">, string> = {
  stir: "Keep stirring so nothing sticks",
  oil_separates: "Oil separates and shines at the edges",
  golden_onions: "Onions turn golden brown",
  mushy: "Soft and mushy — mash easily with a spoon",
  toss: "Toss everything together",
  pressure_whistle: "Count the pressure-cooker whistles",
  simmer: "Small, lazy bubbles — a gentle simmer",
  boil: "Big rolling bubbles — a full boil",
  tadka_splutter: "Seeds splutter and crackle in hot oil",
  knead: "Knead until smooth and soft",
  rest: "Cover and let it rest",
  chop: "Chop finely",
  fry_golden: "Fry until golden and crisp",
};
