// Combines the ingredients of several recipes into one list.
// Quantities are free text ("1/2", "to taste"), so numbers are summed only when
// the unit is known to be compatible. Anything else is kept side by side.

export type RawIngredient = { name: string; quantity?: string; unit?: string };
export type MergedIngredient = {
  /** Stable id used to store have/need flags. Same for "Tomatoes" and "tomato". */
  key: string;
  /** Display name, as written in the first recipe that uses it. */
  name: string;
  /** e.g. ["1.5 kg", "2 cup", "to taste"]. Empty if no recipe gave an amount. */
  amounts: string[];
  /** Titles of the recipes that use it. */
  recipes: string[];
};

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };

/** "1", "1.5", "1/2", "1 1/2", "1½", "½" -> number. Anything else (ranges, words) -> null. */
export function parseQuantity(input: string): number | null {
  const q = input.trim();
  if (!q) return null;
  let m = q.match(/^(\d+)?\s*([½¼¾⅓⅔⅛])$/);
  if (m) return Number(m[1] ?? 0) + FRACTIONS[m[2]!]!;
  m = q.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return Number(m[3]) === 0 ? null : Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = q.match(/^(\d+)\/(\d+)$/);
  if (m) return Number(m[2]) === 0 ? null : Number(m[1]) / Number(m[2]);
  m = q.match(/^\d+(?:\.\d+)?$/);
  if (m) return Number(q);
  return null;
}

const UNIT_ALIASES: Record<string, string> = {
  gram: "g", grams: "g", gr: "g", kilogram: "kg", kilograms: "kg", kgs: "kg",
  milliliter: "ml", milliliters: "ml", millilitre: "ml", millilitres: "ml", mls: "ml",
  liter: "l", liters: "l", litre: "l", litres: "l", ltr: "l",
  teaspoon: "tsp", teaspoons: "tsp", tsps: "tsp", tablespoon: "tbsp", tablespoons: "tbsp", tbsps: "tbsp", tbs: "tbsp",
  ounce: "oz", ounces: "oz", pound: "lb", pounds: "lb", lbs: "lb",
  pcs: "", pc: "", piece: "", pieces: "", whole: "",
  halves: "half", leaves: "leaf",
  // Sizes describe the item, not a measure, so "1 large" and "1" onion add up.
  small: "", medium: "", large: "", big: "",
};

export function normalizeUnit(unit: string): string {
  let u = unit.trim().toLowerCase().replace(/\.$/, "");
  if (u in UNIT_ALIASES) return UNIT_ALIASES[u]!;
  if (u.length > 3 && u.endsWith("s") && !u.endsWith("ss")) u = u.slice(0, -1); // cloves -> clove
  return u;
}

// Units that convert into a shared base unit (the family).
const CONVERT: Record<string, { family: string; factor: number }> = {
  g: { family: "g", factor: 1 }, kg: { family: "g", factor: 1000 },
  ml: { family: "ml", factor: 1 }, l: { family: "ml", factor: 1000 },
  tsp: { family: "tsp", factor: 1 }, tbsp: { family: "tsp", factor: 3 },
  oz: { family: "oz", factor: 1 }, lb: { family: "oz", factor: 16 },
};
const familyOf = (unit: string) => CONVERT[unit] ?? { family: unit, factor: 1 };

const fmt = (n: number) => String(Number(n.toFixed(2)));

function formatAmount(total: number, family: string): string {
  if (family === "g" && total >= 1000) return `${fmt(total / 1000)} kg`;
  if (family === "ml" && total >= 1000) return `${fmt(total / 1000)} l`;
  if (family === "tsp" && total >= 3 && Number.isInteger(total / 3)) return `${fmt(total / 3)} tbsp`;
  if (family === "oz" && total >= 16) return `${fmt(total / 16)} lb`;
  return `${fmt(total)} ${family}`.trim();
}

/** Lower-case, drop "(...)" and punctuation, and singularize the last word. */
export function ingredientKey(name: string): string {
  const words = name.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/\s+/).filter(Boolean);
  const last = words.pop();
  if (last) {
    let w = last;
    if (w.length > 3) {
      if (w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
      else if (/(ch|sh|x|o)es$/.test(w)) w = w.slice(0, -2);
      else if (w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
    }
    words.push(w);
  }
  return words.join(" ");
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Acc = { name: string; numeric: Map<string, number>; text: string[]; recipes: string[] };

export function mergeIngredients(sources: { recipeTitle: string; ingredients: RawIngredient[] }[]): MergedIngredient[] {
  const acc = new Map<string, Acc>();
  for (const src of sources) {
    for (const ing of src.ingredients) {
      const key = ingredientKey(ing.name);
      if (!key) continue;
      let a = acc.get(key);
      if (!a) acc.set(key, (a = { name: capitalize(ing.name.trim()), numeric: new Map(), text: [], recipes: [] }));
      if (!a.recipes.includes(src.recipeTitle)) a.recipes.push(src.recipeTitle);

      const qty = (ing.quantity ?? "").trim();
      const unit = normalizeUnit(ing.unit ?? "");
      const n = parseQuantity(qty);
      if (n !== null) {
        const { family, factor } = familyOf(unit);
        a.numeric.set(family, (a.numeric.get(family) ?? 0) + n * factor);
      } else if (qty) {
        const t = `${qty} ${unit}`.trim();
        if (!a.text.includes(t)) a.text.push(t);
      }
    }
  }
  return [...acc.entries()]
    .map(([key, a]) => ({
      key,
      name: a.name,
      amounts: [...[...a.numeric].map(([family, total]) => formatAmount(total, family)), ...a.text],
      recipes: a.recipes,
    }))
    .sort((x, y) => x.name.localeCompare(y.name));
}
