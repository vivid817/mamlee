export type Ingredient = { name: string; quantity: string; unit?: string; note?: string };
export type Step = { text: string };

export type RecipeContent = {
  title: string;
  description: string;
  cuisine: string;
  servings: number;
  timeMinutes: number | null;
  ingredients: Ingredient[];
  steps: Step[];
  tags: string[];
};

export type Photo = { id: string; url: string; source: "upload" | "url" };

export type Recipe = RecipeContent & {
  id: string;
  notes: string;
  favorite: boolean;
  visibility: string;
  photos: Photo[];
  coverPhotoUrl: string | null;
  canRevert: boolean;
  updatedAt: string;
};

export type Draft = RecipeContent & { confidence: number; caveats: string[] };
export type GenerateResult = { draft: Draft; photo: Photo };
export type OptimizeResult = { recipe: RecipeContent; changes: string[] };

export const OPTIMIZE_GOALS = [
  { key: "healthier", label: "Healthier" },
  { key: "fewer_ingredients", label: "Fewer ingredients" },
  { key: "vegetarian", label: "Vegetarian" },
  { key: "vegan", label: "Vegan" },
  { key: "gluten_free", label: "Gluten free" },
  { key: "faster", label: "Faster" },
  { key: "budget", label: "Cheaper" },
  { key: "scale_servings", label: "Change servings" },
  { key: "custom", label: "Custom request" },
] as const;
export type OptimizeGoal = (typeof OPTIMIZE_GOALS)[number]["key"];
