import { PHOTO_CUES, type CueFamily } from "./cueCatalog";

/**
 * Picks the photo that shows what the cook should be seeing ("Cumin sizzles", "Masala ready – oil separates")
 * from the step's words, its "ready when" cue and the animated cue the recipe already chose. Pure and on-device:
 * no AI, no cost, works for every recipe already saved. Returns null when nothing fits well, and the app
 * falls back to the animated drawing.
 */
export interface PhotoCue {
  id: string;
  label: string;
  note: string;
  src: string;
}

// Hinglish and synonyms → one word, so "jeera chatakne lage" finds "Cumin sizzles".
const SYNONYMS: Record<string, string> = {
  jeera: "cumin", zeera: "cumin", rai: "mustard", sarson: "mustard", asafoetida: "hing", heeng: "hing",
  kadi: "curry", kadhi: "curry", patta: "leaves", pyaaz: "onion", pyaz: "onion", pyaj: "onion", kanda: "onion", onions: "onion",
  lehsun: "garlic", lahsun: "garlic", lasun: "garlic", adrak: "ginger", tamatar: "tomato", tomatoes: "tomato", haldi: "turmeric",
  mirch: "chilli", mirchi: "chilli", chili: "chilli", dhaniya: "coriander", dhania: "coriander", cilantro: "coriander", pudina: "mint",
  chawal: "rice", chaawal: "rice", atta: "dough", aata: "dough", maida: "flour", besan: "flour", sooji: "rava", suji: "rava", semolina: "rava",
  dahi: "yogurt", curd: "yogurt", doodh: "milk", paani: "water", pani: "water", makhan: "butter", gur: "jaggery", chini: "sugar", namak: "salt",
  seeti: "whistle", siti: "whistle", whistles: "whistle", cooker: "pressure", tadka: "tadka", chhaunk: "tadka", chhonk: "tadka", baghar: "tadka",
  tempering: "tadka", tempered: "tadka", bhuno: "roast", bhunao: "roast", bhuna: "roast", roasted: "roast", ubaal: "boil", ubal: "boil",
  boiling: "boil", boiled: "boil", sunehra: "golden", golden: "golden", brown: "golden", browned: "golden", kadhai: "pan", kadai: "pan", tawa: "pan",
  splutter: "sizzle", splutters: "sizzle", spluttering: "sizzle", crackle: "sizzle", crackles: "sizzle", crackling: "sizzle", pop: "sizzle",
  pops: "sizzle", popping: "sizzle", sizzles: "sizzle", sizzling: "sizzle", chatakne: "sizzle", chatkhe: "sizzle", foams: "foam", foaming: "foam", frothy: "foam",
  translucent: "soft", softened: "soft", soften: "soft", mushy: "soft", naram: "soft", gala: "soft", galne: "soft",
  separates: "separate", separating: "separate", leaves: "leaves", gravy: "gravy", curry: "gravy", thick: "thick", thickens: "thick", thickened: "thick",
  daal: "dal", dhal: "dal", lentils: "dal", lentil: "dal", toor: "dal", arhar: "dal", moong: "dal", masoor: "dal", rajma: "beans", chana: "beans", chole: "beans",
  sabzi: "vegetables", sabji: "vegetables", vegetable: "vegetables", veggies: "vegetables", aloo: "potato", potatoes: "potato", gobi: "cauliflower", matar: "peas",
  roti: "dough", chapati: "dough", paratha: "dough", kneaded: "dough", knead: "dough", mash: "mash", mashes: "mash", mashed: "mash",
  simmering: "simmer", simmers: "simmer", fried: "fry", frying: "fry", toasted: "roast", toast: "roast", fragrant: "aroma", aromatic: "aroma", khushboo: "aroma", smell: "aroma",
  oily: "oil", tel: "oil", rise: "rise", rises: "rise", rising: "rise", risen: "rise", uphan: "rise",
  peanut: "nuts", peanuts: "nuts", moongphali: "nuts", cashew: "nuts", cashews: "nuts", kaju: "nuts", badam: "nuts", almonds: "nuts", nut: "nuts",
  chopped: "chop", kati: "chop", kata: "chop", kate: "chop", kaat: "chop", kaato: "chop", katna: "chop",
  finely: "fine", bareek: "fine", barik: "fine", minced: "fine", mince: "fine", diced: "dice", sliced: "slice", lambi: "slice",
  grated: "grate", kaddukas: "grate", crushed: "crush", kucha: "crush", kuta: "crush", kootna: "crush", pureed: "puree", puree: "puree",
  whites: "meringue", proof: "rise", proofed: "rise", proofing: "rise", soak: "soak", soaked: "soak", soaking: "soak", bhigo: "soak", bhigoya: "soak", shimmering: "shimmer", shines: "shimmer", smoking: "smoke", smokes: "smoke",
};
const STOP = new Set(
  "a an the and or of to in on with for is are it its it's be until till when as at by from into then this that your you so add stir cook let put take keep about get some more little bit minutes minute min mins seconds ready done cooked after before then while again slightly little well finish finished finishing look looks hui hua huye hai ho jaye tak aur se mein ko ka ki ke".split(" "),
);

/** How or how far something is cooked: missing these from the step is fine (only a missing food is a mismatch). */
const METHOD = new Set(
  "roast fry boil simmer sear golden soft crisp raw fresh chop dice slice grate melt rest hot thick thin smoke stir toss steam bake grill sizzle foam rise soak whisk mix knead wash clean cut minced crush paste ground half overcook undercook".split(" ").map((w) => w),
);

function stem(w: string) {
  if (SYNONYMS[w]) return SYNONYMS[w];
  let s = w;
  if (s.length > 5 && s.endsWith("ing")) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith("ed")) s = s.slice(0, -2);
  else if (s.length > 4 && s.endsWith("es")) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith("s") && !s.endsWith("ss")) s = s.slice(0, -1);
  return SYNONYMS[s] ?? s;
}
export const tokens = (t: string) =>
  t
    .toLowerCase()
    .replace(/[–—-]/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem)
    .filter((w) => !STOP.has(w));

// Catalog index: tokens per cue (label counts more than the note) and how rare each token is.
const INDEX = PHOTO_CUES.map(([id, label, note, family]) => ({
  id,
  label,
  note,
  family,
  label_t: new Set(tokens(label)),
  note_t: new Set(tokens(note)),
}));
const DF = new Map<string, number>();
for (const c of INDEX) for (const t of new Set([...c.label_t, ...c.note_t])) DF.set(t, (DF.get(t) ?? 0) + 1);
const idf = (t: string) => Math.log((INDEX.length + 1) / ((DF.get(t) ?? 0) + 0.5));

export interface CueQuery {
  /** "Ready when" text: the strongest signal (it describes the look). */
  doneness?: string | null;
  /** The step or task text. */
  text: string;
  /** Label of the animated cue the recipe already chose, if any ("Oil separates"). */
  hint?: string | null;
  /** Prefer these families (an Indian recipe prefers the Indian sheet on ties). */
  prefer?: CueFamily[];
  /** Families to avoid entirely (e.g. "baking" for a tadka step). */
  exclude?: CueFamily[];
  /** Only these families (chopping items only show cut ingredients). */
  only?: CueFamily[];
}

export function matchPhotoCue(q: CueQuery, minScore = 4.2): PhotoCue | null {
  const [top] = rankPhotoCues(q, 1);
  if (!top || top.score < minScore) return null;
  return { id: top.id, label: top.label, note: top.note, src: `/cues/${top.id}.webp` };
}

/** The best few cues with their scores (for tuning and tests). */
export function rankPhotoCues(q: CueQuery, n = 5): Array<{ id: string; label: string; note: string; score: number }> {
  const weights = new Map<string, number>();
  const add = (s: string | null | undefined, w: number) => {
    for (const t of tokens(s ?? "")) weights.set(t, Math.max(weights.get(t) ?? 0, w));
  };
  add(q.text, 1);
  add(q.hint, 1.3);
  add(q.doneness, 1.6);
  if (!weights.size) return [];
  const stepWords = new Set([...tokens(q.text), ...tokens(q.doneness ?? "")]);
  // Named in both the step and its "ready when": that's what the step is about ("fry the peanuts… peanuts turn golden").
  const doneWords = new Set(tokens(q.doneness ?? ""));
  for (const t of tokens(q.text)) if (doneWords.has(t)) weights.set(t, (weights.get(t) ?? 0) * 1.4);
  const hintWords = new Set(tokens(q.hint ?? ""));
  const scored: Array<{ id: string; label: string; note: string; score: number }> = [];
  for (const c of INDEX) {
    if (q.exclude?.includes(c.family) || (q.only && !q.only.includes(c.family))) continue;
    let score = 0;
    let labelHits = 0;
    let fromStep = false;
    let namesThing = false; // at least one hit is a food or thing, not just "golden" / "fragrant" / "boil"
    for (const t of c.label_t) {
      const w = weights.get(t);
      if (w) {
        score += idf(t) * w;
        labelHits++;
        if (stepWords.has(t)) fromStep = true;
        if (!METHOD.has(t) && t !== "aroma") namesThing = true;
      }
    }
    for (const t of c.note_t) {
      const w = weights.get(t);
      if (w && !c.label_t.has(t)) score += idf(t) * w * 0.5;
    }
    // The animated cue the recipe chose ("Oil separates…") names a state; a photo whose label is exactly that state fits.
    const isHintState = hintWords.size > 0 && (!q.prefer || q.prefer.includes(c.family)) && [...c.label_t].every((t) => hintWords.has(t));
    if (!labelHits || (!fromStep && !isHintState) || (!namesThing && !isHintState)) continue; // the subject must come from the step itself, not just the hint
    if (isHintState && !fromStep) score += 1.5;
    // A label naming something the step never mentions ("Rice soaked" for soaking dal) is the wrong picture.
    for (const t of c.label_t) if (!weights.has(t) && !METHOD.has(t) && idf(t) > 2.5) score *= 0.5;
    // Most of the label should be explained by the step ("Gravy too thick" needs "thick", not just "gravy").
    const coverage = labelHits / c.label_t.size;
    score *= 0.55 + 0.45 * coverage;
    if (q.prefer?.includes(c.family)) score += 0.6;
    else if (q.prefer) score *= 0.75; // an Indian recipe should rarely show a western pan
    scored.push({ id: c.id, label: c.label, note: c.note, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, n);
}

const byId = (id: string): PhotoCue | null => {
  const c = INDEX.find((x) => x.id === id);
  return c ? { id: c.id, label: c.label, note: c.note, src: `/cues/${c.id}.webp` } : null;
};

/** The photo for a cooking step: what it should look like when it's ready. */
export function stepPhotoCue(s: { text: string; doneness?: string | null; hint?: string | null }, prefer: CueFamily[] | undefined = ["indian"]): PhotoCue | null {
  return matchPhotoCue({ text: s.text, doneness: s.doneness, hint: s.hint, prefer });
}

/** The photo for a prep task (and, for chopping, one per item: "pyaaz — bareek kati hui" → Onion minced). */
export function prepPhotoCue(task: { kind: string; title: string; items: Array<{ text: string }> }): PhotoCue | null {
  if (task.kind === "measure") return byId("ground-spices-fine-powder");
  if (task.kind === "arrange") return byId("whole-spices-for-tempering");
  if (task.kind === "ahead") return matchPhotoCue({ text: task.title, prefer: ["indian", "prep"] });
  return null;
}
export function chopPhotoCue(itemText: string): PhotoCue | null {
  return matchPhotoCue({ text: itemText, only: ["prep", "indian"], prefer: ["prep"] }, 3.2);
}

/** Indian recipes (or unknown) prefer the Indian photos on a tie; other cuisines get no preference. */
export function cueFamiliesFor(cuisineRegion?: string | null): CueFamily[] | undefined {
  if (!cuisineRegion || /india|punjab|gujarat|bengal|south|north|maharash|kerala|tamil|telugu|andhra|hyderabad|mughlai|rajasthan|goa|bihar|kashmir|desi|dhaba/i.test(cuisineRegion)) return ["indian"];
  return undefined;
}
