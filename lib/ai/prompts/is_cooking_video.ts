import { UNTRUSTED_RULE } from "@/lib/safety";

export const GATE_VERSION = "is_cooking_video.v1";

export const GATE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "reason", "descriptionHasFullRecipe", "language", "unsafe"],
  properties: {
    verdict: { type: "string", enum: ["recipe", "food_not_recipe", "not_food", "unclear"] },
    reason: { type: "string", description: "≤ 15 words" },
    descriptionHasFullRecipe: { type: "boolean", description: "true only if the description lists ingredients WITH quantities AND method steps" },
    language: { type: "string", enum: ["en", "hi", "hinglish", "other"] },
    unsafe: { type: "boolean", description: "sexual, hateful, violent or dangerous (e.g. drugs, weapons) content" },
  },
} as const;

export interface GateOutput {
  verdict: "recipe" | "food_not_recipe" | "not_food" | "unclear";
  reason: string;
  descriptionHasFullRecipe: boolean;
  language: "en" | "hi" | "hinglish" | "other";
  unsafe: boolean;
}

export const GATE_SYSTEM = `You classify a video from its title, channel, description and the start of its transcript.
"recipe": someone shows how to cook/prepare a dish (any cuisine, any language, including drinks and street food).
"food_not_recipe": food vlog, restaurant review, mukbang, taste test, unboxing — no method to follow.
"not_food": anything else. "unclear": not enough information to tell (e.g. empty description, no transcript).
${UNTRUSTED_RULE}`;
