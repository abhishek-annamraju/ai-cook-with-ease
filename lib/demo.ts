/**
 * Built-in sample recipes for demo mode and the guided tour. Written for this app (not taken from any creator)
 * and built with the same code as a real import (numbers by lib/units), so the demo shows real behaviour at zero AI cost.
 * Hindi steps are pre-written so the helper page works offline.
 */
import type { ExtractOutput } from "@/lib/ai/prompts/extract_recipe";
import type { EnrichOutput } from "@/lib/ai/prompts/eli5_and_cues";
import { applyEnrichment, buildRecipe, type BuildMeta } from "@/lib/recipe/build";
import type { Recipe } from "@/lib/types";

export const DEMO_ID = "demo"; // the tour's recipe (dal tadka)
export const isDemoId = (id: string | null | undefined) => Boolean(id && (id === DEMO_ID || id.startsWith("demo-")));

type RawIng = ExtractOutput["ingredients"][number];
type RawStep = ExtractOutput["steps"][number];
type Src = RawIng["source"];

const ing = (name: string, nameEn: string, sectionId: string | null, qtyRaw: string | null, unitRaw: string | null, source: Src = "creator_said", extra: Partial<RawIng> = {}): RawIng => ({
  name, nameEn, sectionId, prep: null, qtyRaw, unitRaw, source, estimateLow: null, estimateHigh: null, estimateUnit: null,
  confidence: source === "creator_said" || source === "on_screen" ? 0.92 : 0.5, evidence: null, timestampSec: null, optional: false, ...extra,
});
const est = (name: string, nameEn: string, sectionId: string | null, low: number, high: number, unit: string, extra: Partial<RawIng> = {}): RawIng =>
  ing(name, nameEn, sectionId, null, null, "ai_estimated", { estimateLow: low, estimateHigh: high, estimateUnit: unit, ...extra });

const step = (text: string, sectionId: string | null, ingredientNames: string[], extra: Partial<RawStep> = {}): RawStep => ({
  text, sectionId, ingredientNames, timerSec: null, timerSource: "unknown", whistles: null, flame: null, timestampSec: null, evidence: null, confidence: 0.9, ...extra,
});

const base = (p: Partial<ExtractOutput>): ExtractOutput => ({
  isRecipe: true, refusalReason: null, title: "", language: "hinglish", cuisineRegion: null, summary: null, servings: null, servingsSource: "unknown",
  prepMin: null, cookMin: null, passiveMin: null, timeSource: "unknown", equipment: [], sections: [], steps: [], ingredients: [], otherDishes: [], warnings: [], unknowns: [], ...p,
});

interface DemoDef {
  id: string;
  extract: ExtractOutput;
  enrich: EnrichOutput;
  titleHi: string;
  stepsHi: string[];
  meta?: Partial<BuildMeta>;
}

const DEFS: DemoDef[] = [
  {
    id: DEMO_ID,
    titleHi: "ढाबा स्टाइल दाल तड़का",
    extract: base({
      title: "Dhaba-style Dal Tadka", cuisineRegion: "Punjabi", summary: "Everyday toor dal with a smoky jeera-garlic tadka.",
      servings: 4, servingsSource: "creator_said", prepMin: 10, cookMin: 25, passiveMin: 30, timeSource: "creator_said", equipment: ["pressure cooker", "tadka pan"],
      sections: [{ id: "s1", title: "Dal", startSec: null }, { id: "s2", title: "Tadka", startSec: null }],
      steps: [
        step("Wash the toor dal and soak it for 30 minutes.", "s1", ["toor dal"], { timerSec: 1800, timerSource: "creator_said" }),
        step("Pressure cook the dal with 3 cups water, haldi and salt for 3 whistles.", "s1", ["toor dal", "water", "haldi", "namak"], { whistles: 3, flame: "medium" }),
        step("Heat ghee in a small pan and add jeera and hing.", "s2", ["ghee", "jeera", "hing"], { flame: "medium" }),
        step("Add garlic and dry red chillies and fry until the garlic turns golden.", "s2", ["lehsun", "sukhi lal mirch"]),
        step("Add onion and tomato and cook until the oil separates.", "s2", ["pyaaz", "tamatar"], { timerSec: 300, timerSource: "ai_estimated" }),
        step("Pour the tadka over the dal, simmer for 2 minutes and top with coriander.", "s2", ["hara dhaniya"], { timerSec: 120, timerSource: "creator_said", flame: "low" }),
      ],
      ingredients: [
        ing("toor dal", "split pigeon peas", "s1", "1", "katori"),
        ing("water", "water", "s1", "3", "cups"),
        ing("haldi", "turmeric powder", "s1", "1/2", "tsp"),
        ing("namak", "salt", "s1", "swaad anusaar", null),
        est("ghee", "ghee", "s2", 1, 2, "tbsp"),
        ing("jeera", "cumin seeds", "s2", "1", "tsp", "on_screen"),
        ing("hing", "asafoetida", "s2", null, "chutki"),
        ing("lehsun", "garlic", "s2", "6", "kali", "creator_said", { prep: "chopped" }),
        ing("sukhi lal mirch", "dried red chilli", "s2", "2", null),
        ing("pyaaz", "onion", "s2", "1", null, "creator_said", { prep: "finely chopped" }),
        ing("tamatar", "tomato", "s2", "1", null),
        ing("hara dhaniya", "coriander leaves", "s2", null, null, "unknown", { confidence: 0.4 }),
      ],
      unknowns: ["How much hara dhaniya to add on top wasn't said."],
    }),
    enrich: {
      steps: [
        { idx: 0, eli5Text: "Wash the dal and leave it in water for 30 minutes.", doneness: null, visualCueId: "rest", prepAhead: null },
        { idx: 1, eli5Text: "Cook the dal in the pressure cooker with 3 cups water, haldi and salt. Wait for 3 whistles.", doneness: "Dal is soft and mashes easily", visualCueId: "pressure_whistle", prepAhead: null },
        { idx: 2, eli5Text: "Heat ghee. Add jeera and hing.", doneness: "Jeera splutters", visualCueId: "tadka_splutter", prepAhead: null },
        { idx: 3, eli5Text: "Add garlic and red chillies. Fry till golden.", doneness: "Garlic turns golden and smells nutty", visualCueId: "fry_golden", prepAhead: null },
        { idx: 4, eli5Text: "Add onion and tomato. Cook till oil comes out at the sides.", doneness: "Oil shines at the edges", visualCueId: "oil_separates", prepAhead: null },
        { idx: 5, eli5Text: "Pour the tadka on the dal, simmer 2 minutes, add coriander.", doneness: null, visualCueId: "simmer", prepAhead: null },
      ],
      tadka: [
        { name: "jeera", cue: "when the ghee is hot" },
        { name: "hing", cue: "right after the jeera" },
        { name: "lehsun", cue: "when the jeera splutters" },
        { name: "sukhi lal mirch", cue: "with the garlic" },
      ],
      prepAhead: ["Soak the dal 30 minutes before cooking."],
      tags: ["dal", "everyday", "comfort food"],
      dishType: "dal",
    },
    stepsHi: [
      "दाल धोकर 30 मिनट पानी में भिगो दें।",
      "कुकर में दाल, 3 कप पानी, हल्दी और नमक डालकर 3 सीटी लगाएं।",
      "छोटे पैन में घी गरम करें, जीरा और हींग डालें।",
      "लहसुन और सूखी लाल मिर्च डालकर लहसुन सुनहरा होने तक भूनें।",
      "प्याज़ और टमाटर डालकर तब तक पकाएं जब तक तेल अलग न हो जाए।",
      "तड़का दाल पर डालें, 2 मिनट उबालें और हरा धनिया डालें।",
    ],
  },
  {
    id: "demo-poha",
    titleHi: "कांदा पोहा",
    extract: base({
      title: "Kanda Poha", language: "en", cuisineRegion: "Maharashtrian", summary: "Light, lemony breakfast poha with peanuts.",
      servings: 2, servingsSource: "creator_said", prepMin: 5, cookMin: 10, timeSource: "creator_said", equipment: ["kadhai", "strainer"],
      steps: [
        step("Rinse the poha in a strainer and let it rest for 5 minutes.", null, ["poha"], { timerSec: 300, timerSource: "creator_said" }),
        step("Heat oil and fry the peanuts until crunchy, then keep them aside.", null, ["oil", "peanuts"], { flame: "medium" }),
        step("In the same oil add mustard seeds; when they splutter add curry leaves and green chilli.", null, ["mustard seeds", "curry leaves", "green chilli"]),
        step("Add onion and cook for 2 minutes until soft.", null, ["onion"], { timerSec: 120, timerSource: "creator_said", flame: "medium" }),
        step("Add turmeric, poha, salt and sugar, mix gently, cover and steam for 2 minutes.", null, ["turmeric", "poha", "salt", "sugar"], { timerSec: 120, timerSource: "creator_said", flame: "low" }),
        step("Turn off the flame and add lemon juice, peanuts and coriander.", null, ["lemon", "peanuts", "coriander"]),
      ],
      ingredients: [
        ing("poha", "flattened rice", null, "1.5", "cups"),
        ing("oil", "oil", null, "2", "tbsp"),
        ing("peanuts", "peanuts", null, "1", "tbsp"),
        ing("mustard seeds", "mustard seeds", null, "1", "tsp"),
        ing("curry leaves", "curry leaves", null, "8-10", null),
        ing("green chilli", "green chilli", null, "1", null),
        ing("onion", "onion", null, "1", "medium", "creator_said", { prep: "finely chopped" }),
        ing("turmeric", "turmeric powder", null, "1/4", "tsp"),
        ing("salt", "salt", null, "to taste", null),
        ing("sugar", "sugar", null, "1", "tsp"),
        ing("lemon", "lemon", null, "1/2", null, "creator_said", { prep: "juice" }),
        ing("coriander", "coriander leaves", null, "2", "tbsp", "on_screen", { prep: "chopped" }),
      ],
    }),
    enrich: {
      steps: [
        { idx: 0, eli5Text: "Rinse the poha and leave it for 5 minutes.", doneness: "Poha is soft but not mushy", visualCueId: "rest", prepAhead: null },
        { idx: 1, eli5Text: "Fry the peanuts in oil till crunchy. Keep aside.", doneness: "Peanuts turn golden and crackle", visualCueId: "fry_golden", prepAhead: null },
        { idx: 2, eli5Text: "Add mustard seeds. When they pop, add curry leaves and chilli.", doneness: "Seeds pop", visualCueId: "tadka_splutter", prepAhead: null },
        { idx: 3, eli5Text: "Add onion. Cook 2 minutes till soft.", doneness: "Onion looks see-through", visualCueId: "stir", prepAhead: null },
        { idx: 4, eli5Text: "Add turmeric, poha, salt and sugar. Mix softly, cover, steam 2 minutes.", doneness: null, visualCueId: "toss", prepAhead: null },
        { idx: 5, eli5Text: "Flame off. Add lemon, peanuts and coriander.", doneness: null, visualCueId: "toss", prepAhead: null },
      ],
      tadka: [
        { name: "mustard seeds", cue: "when the oil is hot" },
        { name: "curry leaves", cue: "when the seeds splutter" },
        { name: "green chilli", cue: "with the curry leaves" },
      ],
      prepAhead: [],
      tags: ["breakfast", "quick", "light"],
      dishType: "breakfast",
    },
    stepsHi: [
      "पोहा छलनी में धोकर 5 मिनट रखें।",
      "तेल गरम करके मूंगफली कुरकुरी होने तक भूनें और अलग रखें।",
      "उसी तेल में राई डालें; चटकने पर करी पत्ता और हरी मिर्च डालें।",
      "प्याज़ डालकर 2 मिनट नरम होने तक पकाएं।",
      "हल्दी, पोहा, नमक और चीनी डालें, धीरे से मिलाएं, ढककर 2 मिनट भाप दें।",
      "आंच बंद करें, नींबू का रस, मूंगफली और धनिया डालें।",
    ],
  },
  {
    id: "demo-chai",
    titleHi: "अदरक वाली चाय",
    extract: base({
      title: "Adrak Chai", cuisineRegion: "North Indian", summary: "Strong ginger tea, the way Dadi makes it.",
      servings: 2, servingsSource: "ai_estimated", cookMin: 8, timeSource: "ai_estimated",
      steps: [
        step("Boil 1 cup water in a pan.", null, ["water"], { flame: "high" }),
        step("Add crushed ginger and cardamom and boil for 2 minutes.", null, ["adrak", "elaichi"], { timerSec: 120, timerSource: "ai_estimated" }),
        step("Add tea leaves and sugar and boil for 1 minute.", null, ["chai patti", "chini"], { timerSec: 60, timerSource: "ai_estimated" }),
        step("Add 1 cup milk and let it rise 2 to 3 times.", null, ["doodh"], { flame: "medium" }),
        step("Strain and serve hot.", null, []),
      ],
      ingredients: [
        ing("water", "water", null, "1", "cup"),
        ing("adrak", "ginger", null, "andaaz se", null, "creator_said", { prep: "crushed" }),
        ing("elaichi", "green cardamom", null, "2", null, "creator_said", { prep: "crushed" }),
        est("chai patti", "tea leaves", null, 1.5, 2, "tsp"),
        ing("chini", "sugar", null, "apne hisaab se", null),
        ing("doodh", "milk", null, "1", "cup"),
      ],
      unknowns: ["Tea leaves and sugar were 'apne hisaab se' (to your taste)."],
    }),
    enrich: {
      steps: [
        { idx: 0, eli5Text: "Boil 1 cup water.", doneness: "Big bubbles", visualCueId: "boil", prepAhead: null },
        { idx: 1, eli5Text: "Add ginger and cardamom. Boil 2 minutes.", doneness: "Water smells of ginger", visualCueId: "boil", prepAhead: null },
        { idx: 2, eli5Text: "Add tea leaves and sugar. Boil 1 minute.", doneness: "Deep brown colour", visualCueId: "boil", prepAhead: null },
        { idx: 3, eli5Text: "Add 1 cup milk. Let it rise up 2 to 3 times.", doneness: "Rich caramel colour", visualCueId: "boil", prepAhead: null },
        { idx: 4, eli5Text: "Strain and drink hot.", doneness: null, visualCueId: "none", prepAhead: null },
      ],
      tadka: [],
      prepAhead: [],
      tags: ["chai", "drink", "quick"],
      dishType: "drink",
    },
    stepsHi: [
      "पतीले में 1 कप पानी उबालें।",
      "कुटा अदरक और इलायची डालकर 2 मिनट उबालें।",
      "चाय पत्ती और चीनी डालकर 1 मिनट उबालें।",
      "1 कप दूध डालें और 2 से 3 उबाल आने दें।",
      "छानकर गरम परोसें।",
    ],
  },
  {
    id: "demo-paneer",
    titleHi: "पनीर बटर मसाला",
    meta: {
      platform: "youtube",
      inputKind: "transcript",
      inputPenalty: 0.15,
      extraWarnings: ["I only read the captions — I didn't watch the video, so check amounts that matter."],
    },
    extract: base({
      title: "Paneer Butter Masala", cuisineRegion: "Punjabi", summary: "Creamy tomato-butter gravy with soft paneer.",
      servings: null, cookMin: 30, timeSource: "ai_estimated",
      steps: [
        step("Cook tomatoes, onion, cashews and ginger with a little water until soft, then blend smooth.", null, ["tomato", "onion", "cashew", "ginger"], { confidence: 0.7 }),
        step("Melt butter, add the puree, chilli powder and salt and cook until thick.", null, ["butter", "kashmiri chilli powder", "salt"], { confidence: 0.55, timerSec: 600, timerSource: "ai_estimated" }),
        step("Add cream, kasuri methi and paneer and simmer for a few minutes.", null, ["cream", "kasuri methi", "paneer"], { confidence: 0.5 }),
      ],
      ingredients: [
        ing("tomato", "tomato", null, "4", null, "creator_said", { confidence: 0.8 }),
        ing("onion", "onion", null, "1", null, "creator_said", { confidence: 0.7 }),
        est("cashew", "cashew", null, 10, 12, "piece"),
        ing("ginger", "ginger", null, null, null, "unknown", { confidence: 0.3 }),
        est("butter", "butter", null, 2, 3, "tbsp"),
        ing("kashmiri chilli powder", "kashmiri chilli powder", null, "1", "tsp", "creator_said", { confidence: 0.75 }),
        ing("salt", "salt", null, "to taste", null),
        ing("cream", "cream", null, null, null, "unknown", { confidence: 0.3 }),
        ing("kasuri methi", "dried fenugreek leaves", null, "1", "tsp", "creator_said", { confidence: 0.7 }),
        ing("paneer", "paneer", null, "200", "g", "creator_said", { confidence: 0.85 }),
      ],
      warnings: ["Some words in the captions were unclear (music over the narration)."],
      unknowns: ["How much cream goes in wasn't clear.", "Ginger amount wasn't said."],
    }),
    enrich: {
      steps: [
        { idx: 0, eli5Text: "Cook tomato, onion, cashews and ginger with a little water till soft. Blend smooth.", doneness: "Tomatoes are mushy", visualCueId: "mushy", prepAhead: null },
        { idx: 1, eli5Text: "Melt butter. Add the puree, chilli powder and salt. Cook till thick.", doneness: "Butter shines on top", visualCueId: "oil_separates", prepAhead: null },
        { idx: 2, eli5Text: "Add cream, kasuri methi and paneer. Simmer a few minutes.", doneness: null, visualCueId: "simmer", prepAhead: null },
      ],
      tadka: [],
      prepAhead: [],
      tags: ["paneer", "curry", "party"],
      dishType: "curry",
    },
    stepsHi: [
      "टमाटर, प्याज़, काजू और अदरक को थोड़े पानी में नरम होने तक पकाएं, फिर बारीक पीस लें।",
      "मक्खन पिघलाएं, प्यूरी, मिर्च पाउडर और नमक डालकर गाढ़ा होने तक पकाएं।",
      "क्रीम, कसूरी मेथी और पनीर डालकर कुछ मिनट पकाएं।",
    ],
  },
];

const cache = new Map<string, Recipe>();

function build(d: DemoDef): Recipe {
  const r = applyEnrichment(
    buildRecipe(d.extract, { id: d.id, sourceUrl: "", platform: "text", creator: { name: "Grandma's Kitchen sample" }, inputKind: "text", ...d.meta }),
    d.enrich,
  );
  return {
    ...r,
    titleHi: d.titleHi,
    steps: r.steps.map((s, i) => ({ ...s, textHi: d.stepsHi[i] ?? null })),
    createdAt: "2026-12-01T00:00:00.000Z",
    extraction: { ...r.extraction, model: "sample (no AI)", pipeline: ["sample"], promptVersions: [], costUsd: 0 },
  };
}

export const DEMO_IDS = DEFS.map((d) => d.id);

export function demoRecipeById(id: string): Recipe | null {
  if (!cache.has(id)) {
    const d = DEFS.find((x) => x.id === id);
    if (!d) return null;
    cache.set(id, build(d));
  }
  return cache.get(id)!;
}

/** The tour's sample recipe (dal tadka). */
export const demoRecipe = () => demoRecipeById(DEMO_ID)!;
export const demoRecipes = () => DEMO_IDS.map((id) => demoRecipeById(id)!);
