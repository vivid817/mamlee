import type { Ingredient, RecipeContent } from "../api/types";

export type IngredientDiff = {
  added: Ingredient[];
  removed: Ingredient[];
  changed: { before: Ingredient; after: Ingredient }[];
};

const key = (i: Ingredient) => i.name.trim().toLowerCase();
const same = (a: Ingredient, b: Ingredient) =>
  a.quantity.trim() === b.quantity.trim() &&
  (a.unit ?? "").trim() === (b.unit ?? "").trim() &&
  (a.note ?? "").trim() === (b.note ?? "").trim();

export function diffIngredients(before: Ingredient[], after: Ingredient[]): IngredientDiff {
  const b = new Map(before.map((i) => [key(i), i]));
  const a = new Map(after.map((i) => [key(i), i]));
  const out: IngredientDiff = { added: [], removed: [], changed: [] };
  for (const [k, ing] of a) {
    const old = b.get(k);
    if (!old) out.added.push(ing);
    else if (!same(old, ing)) out.changed.push({ before: old, after: ing });
  }
  for (const [k, ing] of b) if (!a.has(k)) out.removed.push(ing);
  return out;
}

export function stepsChanged(before: RecipeContent["steps"], after: RecipeContent["steps"]) {
  return before.length !== after.length || before.some((s, i) => s.text.trim() !== after[i].text.trim());
}

export const formatIngredient = (i: Ingredient) =>
  [i.quantity, i.unit, i.name].filter((p) => p && p.trim()).join(" ") + (i.note ? ` (${i.note})` : "");

/** Parse a comma-separated tag input into trimmed, de-duplicated, non-empty tags. */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.split(",")) {
    const t = raw.trim();
    if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); }
  }
  return out;
}
