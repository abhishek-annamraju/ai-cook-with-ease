/**
 * A built-in sample recipe ("demo") for the guided tour and the "Try a sample" link.
 * Written for this app (not taken from any creator), and built with the same code as a real import,
 * so the tour shows real behaviour at zero AI cost.
 */
import type { ExtractOutput } from "@/lib/ai/prompts/extract_recipe";
import type { EnrichOutput } from "@/lib/ai/prompts/eli5_and_cues";
import { applyEnrichment, buildRecipe } from "@/lib/recipe/build";
import type { Recipe } from "@/lib/types";

export const DEMO_ID = "demo";

const ing = (
  name: string,
  nameEn: string,
  sectionId: string,
  qtyRaw: string | null,
  unitRaw: string | null,
  source: ExtractOutput["ingredients"][number]["source"] = "creator_said",
  extra: Partial<ExtractOutput["ingredients"][number]> = {},
): ExtractOutput["ingredients"][number] => ({
  name, nameEn, sectionId, prep: null, qtyRaw, unitRaw, source, estimateLow: null, estimateHigh: null, estimateUnit: null,
  confidence: source === "creator_said" ? 0.92 : 0.5, evidence: null, timestampSec: null, optional: false, ...extra,
});

const step = (text: string, sectionId: string, ingredientNames: string[], extra: Partial<ExtractOutput["steps"][number]> = {}): ExtractOutput["steps"][number] => ({
  text, sectionId, ingredientNames, timerSec: null, timerSource: "unknown", whistles: null, flame: null, timestampSec: null, evidence: null, confidence: 0.9, ...extra,
});

const EXTRACT: ExtractOutput = {
  isRecipe: true,
  refusalReason: null,
  title: "Dhaba-style Dal Tadka",
  language: "hinglish",
  cuisineRegion: "Punjabi",
  summary: "Everyday toor dal with a smoky jeera-garlic tadka.",
  servings: 4,
  servingsSource: "creator_said",
  prepMin: 10,
  cookMin: 25,
  passiveMin: 30,
  timeSource: "creator_said",
  equipment: ["pressure cooker", "tadka pan"],
  sections: [
    { id: "s1", title: "Dal", startSec: null },
    { id: "s2", title: "Tadka", startSec: null },
  ],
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
    ing("ghee", "ghee", "s2", null, null, "ai_estimated", { estimateLow: 1, estimateHigh: 2, estimateUnit: "tbsp" }),
    ing("jeera", "cumin seeds", "s2", "1", "tsp", "on_screen"),
    ing("hing", "asafoetida", "s2", null, "chutki"),
    ing("lehsun", "garlic", "s2", "6", "kali", "creator_said", { prep: "chopped" }),
    ing("sukhi lal mirch", "dried red chilli", "s2", "2", null),
    ing("pyaaz", "onion", "s2", "1", null, "creator_said", { prep: "finely chopped" }),
    ing("tamatar", "tomato", "s2", "1", null),
    ing("hara dhaniya", "coriander leaves", "s2", null, null, "unknown", { confidence: 0.4 }),
  ],
  otherDishes: [],
  warnings: [],
  unknowns: ["How much hara dhaniya to add on top wasn't said."],
};

const ENRICH: EnrichOutput = {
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
};

let cached: Recipe | null = null;

/** The sample recipe, built by the real pipeline code (numbers by lib/units). */
export function demoRecipe(): Recipe {
  if (cached) return cached;
  const r = applyEnrichment(
    buildRecipe(EXTRACT, { id: DEMO_ID, sourceUrl: "", platform: "text", creator: { name: "Grandma's Kitchen sample" }, inputKind: "text" }),
    ENRICH,
  );
  cached = {
    ...r,
    titleHi: "ढाबा स्टाइल दाल तड़का",
    createdAt: "2026-12-01T00:00:00.000Z",
    extraction: { ...r.extraction, model: "sample (no AI)", pipeline: ["sample"], promptVersions: [], costUsd: 0 },
  };
  return cached;
}
