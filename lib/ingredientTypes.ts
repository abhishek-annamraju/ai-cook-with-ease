/** The fixed ingredient types used to group the ingredients list "By type". Order = display order. */
export const INGREDIENT_TYPES = [
  { id: "grain", label: "Rice, grains & flours" },
  { id: "dal", label: "Dals, beans & lentils" },
  { id: "veg", label: "Vegetables" },
  { id: "fruit", label: "Fruits" },
  { id: "meat", label: "Meat, fish & eggs" },
  { id: "dairy", label: "Dairy, paneer & tofu" },
  { id: "herb", label: "Fresh herbs & leaves" },
  { id: "tadka", label: "Tempering (tadka)" },
  { id: "whole", label: "Whole spices & seeds" },
  { id: "masala", label: "Powders & masalas" },
  { id: "nut", label: "Nuts, seeds & dry fruits" },
  { id: "sauce", label: "Sauces, pastes & pickles" },
  { id: "oil", label: "Oils & ghee" },
  { id: "sweet", label: "Salt & sweeteners" },
  { id: "liquid", label: "Water & liquids" },
  { id: "other", label: "Other" },
] as const;

export type IngredientType = (typeof INGREDIENT_TYPES)[number]["id"];
export const INGREDIENT_TYPE_IDS = INGREDIENT_TYPES.map((t) => t.id) as IngredientType[];
export const isIngredientType = (x: unknown): x is IngredientType => typeof x === "string" && (INGREDIENT_TYPE_IDS as string[]).includes(x);
