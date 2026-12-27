import { z } from "zod";

export const ingredientSchema = z.object({
  name: z.string().trim().min(1).max(120),
  // string so values like "1/2" or "to taste" are representable
  quantity: z.string().trim().max(40).default(""),
  unit: z.string().trim().max(30).optional().default(""),
  note: z.string().trim().max(200).optional().default(""),
});

export const stepSchema = z.object({ text: z.string().trim().min(1).max(2000) });

export const recipeContentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).default(""),
  cuisine: z.string().trim().max(80).default(""),
  servings: z.number().int().min(1).max(100).default(2),
  timeMinutes: z.number().int().min(0).max(24 * 60).nullable().default(null),
  ingredients: z.array(ingredientSchema).min(1).max(100),
  steps: z.array(stepSchema).min(1).max(100),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});
export type RecipeContent = z.infer<typeof recipeContentSchema>;

export const draftSchema = recipeContentSchema.extend({
  // 0..1: how sure the model is about the dish and the hidden ingredients
  confidence: z.number().transform((n) => Math.min(1, Math.max(0, n))).default(0.5),
  caveats: z.array(z.string().max(300)).max(10).default([]),
});
export type Draft = z.infer<typeof draftSchema>;

export const OPTIMIZE_GOALS = [
  "healthier", "fewer_ingredients", "vegetarian", "vegan",
  "gluten_free", "faster", "budget", "scale_servings", "custom",
] as const;

export const optimizeRequestSchema = z
  .object({
    goal: z.enum(OPTIMIZE_GOALS),
    servings: z.number().int().min(1).max(100).optional(),
    instructions: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.goal !== "scale_servings" || v.servings, { message: "servings is required for scale_servings" })
  .refine((v) => v.goal !== "custom" || v.instructions, { message: "instructions is required for custom" });

export const optimizeResultSchema = z.object({
  recipe: recipeContentSchema,
  changes: z.array(z.string().max(300)).max(30).default([]),
});

export const caloriesResultSchema = z.object({
  caloriesTotal: z.number().int().min(0).max(100_000),
  caloriesPerServing: z.number().int().min(0).max(20_000),
});

export const visibilitySchema = z.enum(["public", "private"]);

// Fixed price tiers for paid recipes, matching Apple In-App Purchase products that
// must be created in App Store Connect (StoreKit has no API for arbitrary per-item
// prices). "free" means the recipe is not for sale. Keep in sync with the
// `appleProductId`s actually configured in App Store Connect before enabling sales.
export const PRICE_TIERS = {
  free: { cents: 0, appleProductId: null },
  tier_099: { cents: 99, appleProductId: "com.mamlee.isear.recipe.tier_099" },
  tier_199: { cents: 199, appleProductId: "com.mamlee.isear.recipe.tier_199" },
  tier_299: { cents: 299, appleProductId: "com.mamlee.isear.recipe.tier_299" },
  tier_499: { cents: 499, appleProductId: "com.mamlee.isear.recipe.tier_499" },
  tier_999: { cents: 999, appleProductId: "com.mamlee.isear.recipe.tier_999" },
} as const;
export type PriceTier = keyof typeof PRICE_TIERS;
export const priceTierSchema = z.enum(Object.keys(PRICE_TIERS) as [PriceTier, ...PriceTier[]]);
// Platform's cut of each sale; the seller is owed the rest. Applied to the tier's
// listed price, not to whatever Apple pays out after its own commission.
export const PLATFORM_FEE_FRACTION = 0.2;

export const recipeUpdateSchema = recipeContentSchema
  .partial()
  .extend({
    notes: z.string().max(10_000).optional(),
    favorite: z.boolean().optional(),
    visibility: visibilitySchema.optional(),
    priceTier: priceTierSchema.optional(),
  })
  .strict();

export const createRecipeSchema = recipeContentSchema.extend({
  notes: z.string().max(10_000).default(""),
  photoIds: z.array(z.string()).max(20).default([]),
  // keep the AI-generated snapshot so the user can revert
  isAiGenerated: z.boolean().default(false),
  // Recipes are public by default; the user can mark a recipe private on creation or later.
  visibility: visibilitySchema.default("public"),
  // "free" unless the owner chooses a paid tier.
  priceTier: priceTierSchema.default("free"),
});

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8).max(200),
});
export const registerSchema = credentialsSchema.extend({
  displayName: z.string().trim().min(1).max(60),
});
