import { describe, expect, it } from "vitest";
import type { PlanIngredient } from "../api/types";
import { formatAmounts, shoppingListText, toBuy } from "./shopping";

const ing = (name: string, amounts: string[], have = false): PlanIngredient => ({ key: name.toLowerCase(), name, amounts, recipes: ["R"], have });

describe("shopping list", () => {
  it("joins several amounts and tolerates none", () => {
    expect(formatAmounts(ing("Sugar", ["2 cup", "100 g"]))).toBe("2 cup + 100 g");
    expect(formatAmounts(ing("Thyme", []))).toBe("");
  });

  it("lists only the ingredients that are not marked as owned", () => {
    const items = [ing("Flour", ["1.5 kg"]), ing("Salt", ["1 tsp"], true), ing("Thyme", [])];
    expect(toBuy(items).map((i) => i.name)).toEqual(["Flour", "Thyme"]);
    expect(shoppingListText("Christmas 2026", items)).toBe(
      "Shopping list: Christmas 2026\n\nProduce:\n• Thyme\n\nPantry:\n• Flour: 1.5 kg",
    );
  });

  it("says so when there is nothing to buy", () => {
    expect(shoppingListText("Dinner", [ing("Salt", ["1 tsp"], true)])).toBe("Shopping list: Dinner\n\nNothing to buy.");
    expect(shoppingListText("Dinner", [])).toBe("Shopping list: Dinner\n\nNothing to buy.");
  });
});
