import type { Prisma } from "@prisma/client";
import type { RecipeContent } from "./schemas.js";

/** Saves AI-written content as a new recipe, keeping a snapshot for "Revert to original AI version". */
export function createAiRecipe(tx: Prisma.TransactionClient, userId: string, content: RecipeContent) {
  return tx.recipe.create({
    data: {
      userId,
      title: content.title, description: content.description, cuisine: content.cuisine,
      servings: content.servings, timeMinutes: content.timeMinutes,
      ingredients: content.ingredients, steps: content.steps, tags: content.tags,
      originalData: content as object,
    },
  });
}
