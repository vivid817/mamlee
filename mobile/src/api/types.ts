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

export type Photo = { id: string; url: string; source: "upload" | "url" | "ai" };

export type Visibility = "public" | "private";

// Keep in sync with backend PRICE_TIERS (src/schemas.ts).
export const PRICE_TIERS = [
  { key: "free", label: "Free", cents: 0 },
  { key: "tier_099", label: "$0.99", cents: 99 },
  { key: "tier_199", label: "$1.99", cents: 199 },
  { key: "tier_299", label: "$2.99", cents: 299 },
  { key: "tier_499", label: "$4.99", cents: 499 },
  { key: "tier_999", label: "$9.99", cents: 999 },
] as const;
export type PriceTier = (typeof PRICE_TIERS)[number]["key"];

export type Recipe = RecipeContent & {
  id: string;
  notes: string;
  favorite: boolean;
  visibility: Visibility;
  priceTier: PriceTier;
  priceCents: number;
  photos: Photo[];
  coverPhotoUrl: string | null;
  canRevert: boolean;
  updatedAt: string;
  // AI estimates, not lab measurements. Null until estimated.
  caloriesTotal: number | null;
  caloriesPerServing: number | null;
  // False when viewing another user's public recipe: notes are hidden and edits are blocked.
  isOwner: boolean;
  // True for a paid recipe the viewer hasn't bought yet: ingredients/steps are empty.
  locked: boolean;
  // Present only when isOwner is false.
  author?: { id: string; displayName: string };
};

/** A recipe as shown in the cross-user Home feed: no notes, no owner-only actions. */
export type FeedRecipe = {
  id: string;
  title: string;
  description: string;
  cuisine: string;
  servings: number;
  timeMinutes: number | null;
  tags: string[];
  caloriesTotal: number | null;
  caloriesPerServing: number | null;
  priceTier: PriceTier;
  priceCents: number;
  photos: Photo[];
  coverPhotoUrl: string | null;
  author: { id: string; displayName: string };
  updatedAt: string;
};

/** A recipe the current user has purchased (the "Paid" tab). */
export type PurchasedRecipe = FeedRecipe & { purchasedAt: string };

export type FeedScope = "explore" | "following";

/** A minimal public profile: another user's display name, counts, and public recipes. */
export type UserProfile = {
  id: string;
  displayName: string;
  followerCount: number;
  followingCount: number;
  isFollowing: boolean;
  isSelf: boolean;
  recipes: FeedRecipe[];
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

export const COURSES = [
  { key: "starter", label: "Starter" },
  { key: "main", label: "Main" },
  { key: "side", label: "Side" },
  { key: "dessert", label: "Dessert" },
  { key: "drink", label: "Drink" },
  { key: "other", label: "Other" },
] as const;
export type Course = (typeof COURSES)[number]["key"];

export type PlanItem = {
  id: string;
  course: Course;
  recipe: { id: string; title: string; servings: number; timeMinutes: number | null; coverPhotoUrl: string | null };
};
export type Plan = {
  id: string;
  name: string;
  /** "YYYY-MM-DD" or null */
  date: string | null;
  notes: string;
  items: PlanItem[];
  updatedAt: string;
};
/** One ingredient of a plan, merged across all its recipes. */
export type PlanIngredient = {
  /** Normalized name; identifies the ingredient when flagging it. */
  key: string;
  name: string;
  /** Totals, e.g. ["1.5 kg"] or ["2 cup", "100 g"] when units can't be combined. May be empty. */
  amounts: string[];
  /** Titles of the recipes that use it. */
  recipes: string[];
  /** true = already in the kitchen, false = needs to be bought. */
  have: boolean;
};
