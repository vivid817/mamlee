import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/db.js";

let app: Awaited<ReturnType<typeof buildApp>>;
let a: string;
let b: string;
const h = (t: string) => ({ authorization: `Bearer ${t}` });

beforeAll(async () => {
  app = await buildApp();
  const reg = async (email: string) =>
    (await app.inject({ method: "POST", url: "/auth/register", payload: { email, password: "password123", displayName: "U" } })).json().token as string;
  a = await reg("ing-a@example.com");
  b = await reg("ing-b@example.com");
});

const mkRecipe = async (t: string, title: string, ingredients: object[]) =>
  (await app.inject({ method: "POST", url: "/recipes", headers: h(t), payload: { title, servings: 2, ingredients, steps: [{ text: "Cook." }] } })).json();

async function planWith(t: string, recipes: { id: string }[]) {
  const plan = (await app.inject({ method: "POST", url: "/plans", headers: h(t), payload: { name: "Dinner" } })).json();
  for (const r of recipes) await app.inject({ method: "POST", url: `/plans/${plan.id}/items`, headers: h(t), payload: { recipeId: r.id } });
  return plan.id as string;
}
const list = async (t: string, id: string) => app.inject({ method: "GET", url: `/plans/${id}/ingredients`, headers: h(t) });
const setHave = (t: string, id: string, key: string, have: boolean) =>
  app.inject({ method: "PUT", url: `/plans/${id}/ingredients/have`, headers: h(t), payload: { key, have } });

describe("plan ingredients", () => {
  it("merges the same ingredient across recipes and starts everything as need-to-buy", async () => {
    const r1 = await mkRecipe(a, "Pasta", [{ name: "Tomatoes", quantity: "400", unit: "g" }, { name: "Salt", quantity: "1", unit: "tsp" }]);
    const r2 = await mkRecipe(a, "Salad", [{ name: "tomato", quantity: "200", unit: "g" }, { name: "Olive oil", quantity: "2", unit: "tbsp" }]);
    const id = await planWith(a, [r1, r2]);
    const res = await list(a, id);
    expect(res.statusCode).toBe(200);
    const items = res.json();
    expect(items.map((i: any) => i.name)).toEqual(["Olive oil", "Salt", "Tomatoes"]);
    expect(items.find((i: any) => i.key === "tomato")).toEqual({
      key: "tomato", name: "Tomatoes", amounts: ["600 g"], recipes: ["Pasta", "Salad"], have: false,
    });
    expect(items.every((i: any) => i.have === false)).toBe(true);
  });

  it("flags an ingredient as have, then back to need", async () => {
    const r = await mkRecipe(a, "Soup", [{ name: "Carrots", quantity: "3" }, { name: "Stock", quantity: "1", unit: "l" }]);
    const id = await planWith(a, [r]);
    const have = await setHave(a, id, "carrot", true);
    expect(have.statusCode).toBe(200);
    expect(have.json().find((i: any) => i.key === "carrot").have).toBe(true);
    expect(have.json().find((i: any) => i.key === "stock").have).toBe(false);
    // Persisted: a fresh read still shows it.
    expect((await list(a, id)).json().find((i: any) => i.key === "carrot").have).toBe(true);
    // Setting it twice is fine.
    expect((await setHave(a, id, "carrot", true)).statusCode).toBe(200);
    const need = await setHave(a, id, "carrot", false);
    expect(need.json().find((i: any) => i.key === "carrot").have).toBe(false);
  });

  it("keeps the flag when a recipe is added and the ingredient list changes", async () => {
    const r1 = await mkRecipe(a, "R1", [{ name: "Flour", quantity: "1", unit: "kg" }]);
    const r2 = await mkRecipe(a, "R2", [{ name: "Flour", quantity: "500", unit: "g" }, { name: "Yeast", quantity: "1" }]);
    const id = await planWith(a, [r1]);
    await setHave(a, id, "flour", true);
    await app.inject({ method: "POST", url: `/plans/${id}/items`, headers: h(a), payload: { recipeId: r2.id } });
    const items = (await list(a, id)).json();
    expect(items.find((i: any) => i.key === "flour")).toMatchObject({ amounts: ["1.5 kg"], have: true });
  });

  it("rejects keys that are not in the plan and bad bodies", async () => {
    const r = await mkRecipe(a, "Toast", [{ name: "Bread", quantity: "2" }]);
    const id = await planWith(a, [r]);
    expect((await setHave(a, id, "unicorn", true)).statusCode).toBe(404);
    expect((await app.inject({ method: "PUT", url: `/plans/${id}/ingredients/have`, headers: h(a), payload: { key: "bread" } })).statusCode).toBe(400);
    expect(await prisma.planIngredientHave.count({ where: { planId: id } })).toBe(0);
  });

  it("is private to the plan owner and needs a login", async () => {
    const r = await mkRecipe(a, "Private", [{ name: "Secret", quantity: "1" }]);
    const id = await planWith(a, [r]);
    expect((await list(b, id)).statusCode).toBe(404);
    expect((await setHave(b, id, "secret", true)).statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url: `/plans/${id}/ingredients` })).statusCode).toBe(401);
  });

  it("returns an empty list for an empty plan and removes flags with the plan", async () => {
    const empty = await planWith(a, []);
    expect((await list(a, empty)).json()).toEqual([]);
    const r = await mkRecipe(a, "Gone", [{ name: "Rice", quantity: "1", unit: "cup" }]);
    const id = await planWith(a, [r]);
    await setHave(a, id, "rice", true);
    await app.inject({ method: "DELETE", url: `/plans/${id}`, headers: h(a) });
    expect(await prisma.planIngredientHave.count({ where: { planId: id } })).toBe(0);
  });
});
