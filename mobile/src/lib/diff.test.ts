import { describe, expect, it } from "vitest";
import { diffIngredients, formatIngredient, parseTags, stepsChanged } from "./diff";

const ing = (name: string, quantity = "1", unit = "") => ({ name, quantity, unit, note: "" });

describe("diffIngredients", () => {
  it("finds added, removed and changed, ignoring case", () => {
    const d = diffIngredients(
      [ing("Butter", "50", "g"), ing("Salt"), ing("Sugar")],
      [ing("butter", "20", "g"), ing("salt"), ing("Honey")],
    );
    expect(d.added.map((i) => i.name)).toEqual(["Honey"]);
    expect(d.removed.map((i) => i.name)).toEqual(["Sugar"]);
    expect(d.changed).toHaveLength(1);
    expect(d.changed[0].after.quantity).toBe("20");
  });
  it("reports nothing for identical lists", () => {
    const d = diffIngredients([ing("a")], [ing("a")]);
    expect(d).toEqual({ added: [], removed: [], changed: [] });
  });
});

describe("helpers", () => {
  it("detects step changes", () => {
    expect(stepsChanged([{ text: "a" }], [{ text: "a " }])).toBe(false);
    expect(stepsChanged([{ text: "a" }], [{ text: "b" }])).toBe(true);
    expect(stepsChanged([{ text: "a" }], [{ text: "a" }, { text: "b" }])).toBe(true);
  });
  it("formats ingredients without stray spaces", () => {
    expect(formatIngredient({ name: "salt", quantity: "", unit: "" })).toBe("salt");
    expect(formatIngredient({ name: "garlic", quantity: "2", unit: "cloves", note: "minced" })).toBe("2 cloves garlic (minced)");
  });
  it("parses tags", () => {
    expect(parseTags(" pasta, Pasta,, quick ")).toEqual(["pasta", "quick"]);
  });
});
