import { describe, expect, it } from "vitest";
import { ingredientKey, mergeIngredients, normalizeUnit, parseQuantity } from "../src/ingredients.js";

describe("parseQuantity", () => {
  it("reads whole numbers, decimals and fractions", () => {
    expect(parseQuantity("2")).toBe(2);
    expect(parseQuantity("1.5")).toBe(1.5);
    expect(parseQuantity("1/2")).toBe(0.5);
    expect(parseQuantity("1 1/2")).toBe(1.5);
    expect(parseQuantity("1½")).toBe(1.5);
    expect(parseQuantity("½")).toBe(0.5);
  });
  it("returns null for words, ranges, empty and a zero denominator", () => {
    for (const q of ["", "to taste", "2-3", "a pinch", "1/0"]) expect(parseQuantity(q)).toBeNull();
  });
});

describe("normalizeUnit", () => {
  it("maps aliases and plurals", () => {
    expect(normalizeUnit("Grams")).toBe("g");
    expect(normalizeUnit("tablespoons")).toBe("tbsp");
    expect(normalizeUnit("cloves")).toBe("clove");
    expect(normalizeUnit("pcs")).toBe("");
    expect(normalizeUnit("halves")).toBe("half");
    expect(normalizeUnit("Large")).toBe("");
  });
});

describe("ingredientKey", () => {
  it("treats plurals, case and brackets as the same ingredient", () => {
    expect(ingredientKey("Tomatoes")).toBe(ingredientKey("tomato"));
    expect(ingredientKey("Red onions (diced)")).toBe(ingredientKey("red onion"));
    expect(ingredientKey("Berries")).toBe(ingredientKey("berry"));
    expect(ingredientKey("Eggs")).toBe("egg");
  });
  it("leaves words that only look plural alone", () => {
    expect(ingredientKey("Hummus")).toBe("hummus");
    expect(ingredientKey("Asparagus")).toBe("asparagus");
  });
});

describe("mergeIngredients", () => {
  it("sums compatible units and converts up", () => {
    const out = mergeIngredients([
      { recipeTitle: "Bread", ingredients: [{ name: "Flour", quantity: "600", unit: "g" }] },
      { recipeTitle: "Cake", ingredients: [{ name: "flour", quantity: "0.5", unit: "kg" }] },
    ]);
    expect(out).toEqual([{ key: "flour", name: "Flour", amounts: ["1.1 kg"], recipes: ["Bread", "Cake"] }]);
  });

  it("sums fractions and unitless counts across plural names", () => {
    const out = mergeIngredients([
      { recipeTitle: "A", ingredients: [{ name: "Egg", quantity: "2" }] },
      { recipeTitle: "B", ingredients: [{ name: "Eggs", quantity: "3", unit: "pcs" }] },
      { recipeTitle: "C", ingredients: [{ name: "Butter", quantity: "1/2", unit: "cup" }, { name: "butter", quantity: "1/4", unit: "cups" }] },
    ]);
    expect(out.find((i) => i.key === "egg")!.amounts).toEqual(["5"]);
    expect(out.find((i) => i.key === "butter")!.amounts).toEqual(["0.75 cup"]);
  });

  it("keeps incompatible units and text amounts side by side", () => {
    const out = mergeIngredients([
      { recipeTitle: "A", ingredients: [{ name: "Salt", quantity: "1", unit: "tsp" }, { name: "Sugar", quantity: "2", unit: "cups" }] },
      { recipeTitle: "B", ingredients: [{ name: "Salt", quantity: "to taste" }, { name: "Sugar", quantity: "100", unit: "g" }] },
      { recipeTitle: "C", ingredients: [{ name: "Salt", quantity: "2", unit: "tbsp" }] },
    ]);
    expect(out.find((i) => i.key === "salt")!.amounts).toEqual(["7 tsp", "to taste"]);
    expect(out.find((i) => i.key === "sugar")!.amounts).toEqual(["2 cup", "100 g"]);
  });

  it("converts teaspoons to tablespoons only when it divides evenly", () => {
    const six = mergeIngredients([{ recipeTitle: "A", ingredients: [{ name: "Oil", quantity: "2", unit: "tsp" }, { name: "Oil", quantity: "1", unit: "tbsp" }, { name: "Oil", quantity: "1", unit: "tbsp" }] }]);
    expect(six[0]!.amounts).toEqual(["8 tsp"]);
    const nine = mergeIngredients([{ recipeTitle: "A", ingredients: [{ name: "Oil", quantity: "3", unit: "tbsp" }] }]);
    expect(nine[0]!.amounts).toEqual(["3 tbsp"]);
  });

  it("lists an ingredient with no amount, counts each recipe once, and sorts by name", () => {
    const out = mergeIngredients([
      { recipeTitle: "A", ingredients: [{ name: "Thyme", quantity: "" }, { name: "Basil", quantity: "1", unit: "bunch" }, { name: "Basil", quantity: "1", unit: "bunch" }] },
    ]);
    expect(out.map((i) => i.name)).toEqual(["Basil", "Thyme"]);
    expect(out[0]).toMatchObject({ amounts: ["2 bunch"], recipes: ["A"] });
    expect(out[1]!.amounts).toEqual([]);
  });

  it("adds sized items to plain counts and capitalizes the display name", () => {
    const out = mergeIngredients([
      { recipeTitle: "A", ingredients: [{ name: "onion", quantity: "1", unit: "large" }] },
      { recipeTitle: "B", ingredients: [{ name: "Onions", quantity: "2" }] },
    ]);
    expect(out).toEqual([{ key: "onion", name: "Onion", amounts: ["3"], recipes: ["A", "B"] }]);
  });
});
