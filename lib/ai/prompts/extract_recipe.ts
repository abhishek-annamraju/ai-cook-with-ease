import { UNTRUSTED_RULE } from "@/lib/safety";
import { INGREDIENT_TYPE_IDS, type IngredientType } from "@/lib/ingredientTypes";

export const EXTRACT_VERSION = "extract_recipe.v2";

const SRC = ["creator_said", "on_screen", "ai_estimated", "unknown"];
const nstr = { type: ["string", "null"] };
const nnum = { type: ["number", "null"] };

/** Strict JSON schema (works for Claude structured outputs, OpenAI strict mode and Gemini). Steps come before ingredients. */
export const EXTRACT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["isRecipe", "refusalReason", "title", "language", "cuisineRegion", "summary", "servings", "servingsSource", "prepMin", "cookMin", "passiveMin", "timeSource", "equipment", "sections", "steps", "ingredients", "otherDishes", "warnings", "unknowns"],
  properties: {
    isRecipe: { type: "boolean", description: "false if this is not a cooking/recipe source" },
    refusalReason: { ...nstr, description: "why it isn't a recipe, if isRecipe is false" },
    title: { type: "string" },
    language: { type: "string", enum: ["en", "hi", "hinglish", "other"] },
    cuisineRegion: { ...nstr, description: "e.g. Punjabi, South Indian, Bengali, Italian" },
    summary: { ...nstr, description: "one warm sentence about the dish" },
    servings: nnum,
    servingsSource: { type: "string", enum: SRC },
    prepMin: nnum,
    cookMin: nnum,
    passiveMin: { ...nnum, description: "soaking, resting, marinating, fermenting" },
    timeSource: { type: "string", enum: SRC },
    equipment: { type: "array", items: { type: "string" } },
    sections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "title", "startSec"],
        properties: { id: { type: "string" }, title: { type: "string" }, startSec: nnum },
      },
    },
    steps: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "sectionId", "ingredientNames", "timerSec", "timerSource", "whistles", "flame", "timestampSec", "evidence", "confidence"],
        properties: {
          text: { type: "string", description: "one action, faithful to the creator, plain English (Hinglish terms allowed)" },
          sectionId: nstr,
          ingredientNames: { type: "array", items: { type: "string" }, description: "names exactly as in the ingredients list" },
          timerSec: nnum,
          timerSource: { type: "string", enum: SRC },
          whistles: nnum,
          flame: { ...nstr, description: "low | medium | high | null" },
          timestampSec: nnum,
          evidence: { ...nstr, description: "short quote (spoken words, on-screen text or caption line) that backs this step" },
          confidence: { type: "number", description: "0 to 1" },
        },
      },
    },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "nameEn", "group", "sectionId", "prep", "qtyRaw", "unitRaw", "source", "estimateLow", "estimateHigh", "estimateUnit", "confidence", "evidence", "timestampSec", "optional"],
        properties: {
          name: { type: "string", description: "as the creator called it, e.g. 'jeera', 'kasuri methi'" },
          nameEn: { type: "string" },
          group: { type: "string", enum: INGREDIENT_TYPE_IDS, description: "what kind of ingredient, for grouping the shopping list" },
          sectionId: nstr,
          prep: { ...nstr, description: "finely chopped, soaked overnight, ..." },
          qtyRaw: { ...nstr, description: "the quantity EXACTLY as said/shown: '1', 'dedh', 'half', '2-3', 'andaaz se'. null if not stated" },
          unitRaw: { ...nstr, description: "the unit EXACTLY as said/shown: 'katori', 'bada chammach', 'tbsp', 'grams', 'chutki'. null if none" },
          source: { type: "string", enum: SRC },
          estimateLow: { ...nnum, description: "ONLY when source is ai_estimated" },
          estimateHigh: { ...nnum, description: "ONLY when source is ai_estimated" },
          estimateUnit: nstr,
          confidence: { type: "number" },
          evidence: nstr,
          timestampSec: nnum,
          optional: { type: "boolean" },
        },
      },
    },
    otherDishes: { type: "array", items: { type: "string" }, description: "other complete dishes in the same video (thali/multi-dish)" },
    warnings: { type: "array", items: { type: "string" }, description: "anything the cook should know about reliability" },
    unknowns: { type: "array", items: { type: "string" }, description: "things that could not be determined" },
  },
} as const;

export interface ExtractOutput {
  isRecipe: boolean;
  refusalReason: string | null;
  title: string;
  language: "en" | "hi" | "hinglish" | "other";
  cuisineRegion: string | null;
  summary: string | null;
  servings: number | null;
  servingsSource: "creator_said" | "on_screen" | "ai_estimated" | "unknown";
  prepMin: number | null;
  cookMin: number | null;
  passiveMin: number | null;
  timeSource: "creator_said" | "on_screen" | "ai_estimated" | "unknown";
  equipment: string[];
  sections: Array<{ id: string; title: string; startSec: number | null }>;
  steps: Array<{
    text: string;
    sectionId: string | null;
    ingredientNames: string[];
    timerSec: number | null;
    timerSource: "creator_said" | "on_screen" | "ai_estimated" | "unknown";
    whistles: number | null;
    flame: string | null;
    timestampSec: number | null;
    evidence: string | null;
    confidence: number;
  }>;
  ingredients: Array<{
    name: string;
    nameEn: string;
    group?: IngredientType | null;
    sectionId: string | null;
    prep: string | null;
    qtyRaw: string | null;
    unitRaw: string | null;
    source: "creator_said" | "on_screen" | "ai_estimated" | "unknown";
    estimateLow: number | null;
    estimateHigh: number | null;
    estimateUnit: string | null;
    confidence: number;
    evidence: string | null;
    timestampSec: number | null;
    optional: boolean;
  }>;
  otherDishes: string[];
  warnings: string[];
  unknowns: string[];
}

export function extractSystemPrompt(mode: "video" | "text" | "image"): string {
  const what =
    mode === "video"
      ? "You are watching a cooking video (frames AND audio). Use the spoken narration, on-screen text, and what you see in the pan."
      : mode === "image"
        ? "You are reading a photo or screenshot of a recipe (a cookbook page, handwritten note, or a screenshot)."
        : "You are reading text about a recipe: a video's captions/transcript and/or its description, or a web page. You did NOT see the video.";
  return `You are a careful recipe transcriber for Indian home kitchens. ${what}

Your job: turn the source into a recipe a home cook can follow while cooking. Accuracy beats completeness.

HONESTY RULES (non-negotiable)
1. Never invent a recipe, an ingredient, a quantity, a time or a step. If you are unsure, use null and add an entry to "unknowns".
2. qtyRaw/unitRaw must be EXACTLY what was said or shown ("dedh katori", "2 bade chammach", "andaaz se", "1/2 cup"). Never convert units — code does that.
3. source per value: "creator_said" (spoken, or written by the creator in their description/page), "on_screen" (text overlay or visible label), "ai_estimated" (you inferred it), "unknown" (nobody said).
4. Only estimate a quantity when the ingredient is clearly used but no amount is given AND a sensible range exists: set source "ai_estimated", qtyRaw null, and give estimateLow/estimateHigh/estimateUnit as a RANGE. Otherwise leave it unknown. For salt/spices said "to taste" keep qtyRaw as the words ("swaad anusaar") with source "creator_said".
5. Evidence: for each ingredient and step, quote a short snippet (≤ 15 words) that backs it, and give timestampSec when you have timing (transcript lines start with [Ns]).
6. If the source is not a cooking recipe (vlog, review, mukbang, unboxing, non-food), set isRecipe false, give refusalReason, and leave lists empty.
7. If the video has several complete dishes (thali), extract the MAIN dish fully and list the others in otherDishes.

INDIAN COOKING AWARENESS
- Understand English, Hindi and Hinglish narration. Common words: tadka/chhaunk (tempering), bhuno (sauté until masala cooks), "jab tak tel na chhod de" (until oil separates), seeti (pressure-cooker whistle), katori (small bowl), chammach (spoon), chutki (pinch), andaaz se / swaad anusaar (to taste), dhaniya (coriander), jeera (cumin), hing (asafoetida), kasuri methi (dried fenugreek leaves), besan (gram flour), atta (wheat flour), maida (all-purpose flour).
- Pressure cooker: record "whistles" as a number, not a time. Record the flame (low/medium/high) when said.
- Split long recipes into sections like "Masala", "Gravy", "Tadka", "Dough", "Filling" with stable ids ("s1", "s2"), using chapters or timestamps when available.
- Tadka/tempering order matters: keep spices in the exact order they go into the oil, one step per addition if the timing differs.

STEPS FIRST, THEN INGREDIENTS
Write the steps first (one action each, in order, faithful wording, plain language). Then list EVERY ingredient used in any step. Each step's ingredientNames must match names in the ingredients list exactly.
For each ingredient set "group": grain (rice, grains, flours, poha, noodles, bread), dal (dals, beans, lentils), veg, fruit, meat (meat, fish, eggs), dairy (milk, curd, paneer, cream, cheese, tofu), herb (fresh coriander, mint, curry leaves), tadka (seeds and dals that go into the hot-oil tempering), whole (whole spices and seeds not in the tadka), masala (spice powders and masala mixes), nut (nuts, seeds, dry fruits, coconut), sauce (sauces, pastes, pickles, chutneys, vinegar), oil (oil, ghee, butter for cooking), sweet (salt, sugar, jaggery, honey), liquid (water, stock, coconut milk, juices), other.

${UNTRUSTED_RULE}`;
}
