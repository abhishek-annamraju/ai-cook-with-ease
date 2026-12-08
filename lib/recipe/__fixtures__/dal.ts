import type { ExtractOutput } from "@/lib/ai/prompts/extract_recipe";

export const DAL_EXTRACT: ExtractOutput = {
  isRecipe: true, refusalReason: null, title: "Dal Tadka", language: "hinglish", cuisineRegion: "North Indian", summary: "Everyday comfort dal.",
  servings: 4, servingsSource: "creator_said", prepMin: 10, cookMin: 25, passiveMin: 30, timeSource: "ai_estimated", equipment: ["pressure cooker", "tadka pan"],
  sections: [{ id: "s1", title: "Dal", startSec: 0 }, { id: "s2", title: "Tadka", startSec: 120 }],
  steps: [
    { text: "Wash and soak toor dal for 30 minutes.", sectionId: "s1", ingredientNames: ["toor dal"], timerSec: 1800, timerSource: "creator_said", whistles: null, flame: null, timestampSec: 10, evidence: "dal ko aadha ghanta bhigo do", confidence: 0.9 },
    { text: "Pressure cook dal with haldi, salt and 3 cups water for 3 whistles.", sectionId: "s1", ingredientNames: ["toor dal", "haldi", "namak", "water"], timerSec: null, timerSource: "unknown", whistles: 3, flame: "Medium", timestampSec: 40, evidence: "teen seeti", confidence: 0.9 },
    { text: "Heat ghee, add jeera and hing.", sectionId: "s2", ingredientNames: ["ghee", "jeera", "hing"], timerSec: null, timerSource: "unknown", whistles: null, flame: "medium", timestampSec: 130, evidence: null, confidence: 0.85 },
    { text: "Add garlic and fry till golden, then pour over dal.", sectionId: "s2", ingredientNames: ["garlic", "lal mirch"], timerSec: null, timerSource: "unknown", whistles: null, flame: null, timestampSec: 9999, evidence: null, confidence: 0.8 },
  ],
  ingredients: [
    { name: "toor dal", nameEn: "pigeon peas", sectionId: "s1", prep: "washed", qtyRaw: "1", unitRaw: "katori", source: "creator_said", estimateLow: null, estimateHigh: null, estimateUnit: null, confidence: 0.95, evidence: "ek katori toor dal", timestampSec: 8, optional: false },
    { name: "haldi", nameEn: "turmeric", sectionId: "s1", prep: null, qtyRaw: "aadha", unitRaw: "chammach", source: "creator_said", estimateLow: null, estimateHigh: null, estimateUnit: null, confidence: 0.9, evidence: null, timestampSec: null, optional: false },
    { name: "namak", nameEn: "salt", sectionId: "s1", prep: null, qtyRaw: "swaad anusaar", unitRaw: null, source: "creator_said", estimateLow: null, estimateHigh: null, estimateUnit: null, confidence: 0.9, evidence: null, timestampSec: null, optional: false },
    { name: "water", nameEn: "water", sectionId: "s1", prep: null, qtyRaw: "3", unitRaw: "cups", source: "creator_said", estimateLow: null, estimateHigh: null, estimateUnit: null, confidence: 0.9, evidence: null, timestampSec: null, optional: false },
    { name: "ghee", nameEn: "ghee", sectionId: "s2", prep: null, qtyRaw: null, unitRaw: null, source: "ai_estimated", estimateLow: 1, estimateHigh: 2, estimateUnit: "tbsp", confidence: 0.5, evidence: null, timestampSec: null, optional: false },
    { name: "jeera", nameEn: "cumin seeds", sectionId: "s2", prep: null, qtyRaw: "1", unitRaw: "tsp", source: "on_screen", estimateLow: null, estimateHigh: null, estimateUnit: null, confidence: 0.9, evidence: "1 tsp jeera", timestampSec: 131, optional: false },
    { name: "hing", nameEn: "asafoetida", sectionId: "s2", prep: null, qtyRaw: null, unitRaw: "chutki", source: "creator_said", estimateLow: null, estimateHigh: null, estimateUnit: null, confidence: 0.9, evidence: null, timestampSec: null, optional: false },
    { name: "garlic", nameEn: "garlic", sectionId: "s2", prep: "chopped", qtyRaw: null, unitRaw: null, source: "unknown", estimateLow: null, estimateHigh: null, estimateUnit: null, confidence: 0.6, evidence: null, timestampSec: null, optional: false },
    { name: "Toor Dal", nameEn: "pigeon peas", sectionId: null, prep: null, qtyRaw: null, unitRaw: null, source: "unknown", estimateLow: null, estimateHigh: null, estimateUnit: null, confidence: 0.1, evidence: null, timestampSec: null, optional: false },
  ],
  otherDishes: [], warnings: [], unknowns: [],
};
