import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

let app: Awaited<ReturnType<typeof buildApp>>;
let a: string; // owner
let b: string; // other user
const h = (t: string) => ({ authorization: `Bearer ${t}` });
const recipe = (title: string) => ({
  title, servings: 4, ingredients: [{ name: "x", quantity: "1" }], steps: [{ text: "Cook." }],
});

beforeAll(async () => {
  app = await buildApp();
  const reg = async (email: string) =>
    (await app.inject({ method: "POST", url: "/auth/register", payload: { email, password: "password123", displayName: "U" } })).json().token as string;
  a = await reg("plan-a@example.com");
  b = await reg("plan-b@example.com");
});

const mkRecipe = async (t: string, title: string) =>
  (await app.inject({ method: "POST", url: "/recipes", headers: h(t), payload: recipe(title) })).json();
const mkPlan = async (t: string, payload: object) =>
  app.inject({ method: "POST", url: "/plans", headers: h(t), payload });

describe("plans", () => {
  it("creates a plan, adds recipes by course, changes and removes them", async () => {
    const turkey = await mkRecipe(a, "Roast Turkey");
    const pud = await mkRecipe(a, "Christmas Pudding");
    const res = await mkPlan(a, { name: "Christmas 2026", date: "2026-12-25", notes: "8 guests" });
    expect(res.statusCode).toBe(201);
    const plan = res.json();
    expect(plan).toMatchObject({ name: "Christmas 2026", date: "2026-12-25", notes: "8 guests", items: [] });

    const add1 = await app.inject({ method: "POST", url: `/plans/${plan.id}/items`, headers: h(a), payload: { recipeId: turkey.id } });
    expect(add1.statusCode).toBe(201);
    expect(add1.json().items[0]).toMatchObject({ course: "main", recipe: { title: "Roast Turkey", servings: 4 } });

    const add2 = await app.inject({ method: "POST", url: `/plans/${plan.id}/items`, headers: h(a), payload: { recipeId: pud.id, course: "dessert" } });
    expect(add2.json().items.map((i: any) => i.course)).toEqual(["main", "dessert"]);

    const dup = await app.inject({ method: "POST", url: `/plans/${plan.id}/items`, headers: h(a), payload: { recipeId: turkey.id } });
    expect(dup.statusCode).toBe(409);

    const itemId = add2.json().items[1].id;
    const ch = await app.inject({ method: "PATCH", url: `/plans/${plan.id}/items/${itemId}`, headers: h(a), payload: { course: "starter" } });
    expect(ch.json().items[1].course).toBe("starter");
    const badCourse = await app.inject({ method: "PATCH", url: `/plans/${plan.id}/items/${itemId}`, headers: h(a), payload: { course: "brunch" } });
    expect(badCourse.statusCode).toBe(400);

    const inPlans = await app.inject({ url: `/recipes/${pud.id}/plans`, headers: h(a) });
    expect(inPlans.json()).toEqual([{ planId: plan.id, id: itemId }]);

    const rm = await app.inject({ method: "DELETE", url: `/plans/${plan.id}/items/${itemId}`, headers: h(a) });
    expect(rm.json().items).toHaveLength(1);

    const ren = await app.inject({ method: "PATCH", url: `/plans/${plan.id}`, headers: h(a), payload: { name: "Xmas dinner", date: null } });
    expect(ren.json()).toMatchObject({ name: "Xmas dinner", date: null });
  });

  it("validates dates", async () => {
    expect((await mkPlan(a, { name: "x", date: "2026-02-30" })).statusCode).toBe(400);
    expect((await mkPlan(a, { name: "x", date: "25/12/2026" })).statusCode).toBe(400);
    expect((await mkPlan(a, { name: "" })).statusCode).toBe(400);
    expect((await mkPlan(a, { name: "No date" })).statusCode).toBe(201);
  });

  it("orders upcoming, then undated, then past", async () => {
    const t = (await app.inject({ method: "POST", url: "/auth/register", payload: { email: "plan-order@example.com", password: "password123", displayName: "O" } })).json().token;
    await mkPlan(t, { name: "Past", date: "2001-01-01" });
    await mkPlan(t, { name: "Undated" });
    await mkPlan(t, { name: "Far", date: "2999-12-25" });
    await mkPlan(t, { name: "Near", date: "2998-01-01" });
    const names = (await app.inject({ url: "/plans", headers: h(t) })).json().map((p: any) => p.name);
    expect(names).toEqual(["Near", "Far", "Undated", "Past"]);
  });

  it("keeps plans private and blocks other users' recipes", async () => {
    const plan = (await mkPlan(a, { name: "Private" })).json();
    const theirs = await mkRecipe(b, "Not yours");
    expect((await app.inject({ url: `/plans/${plan.id}`, headers: h(b) })).statusCode).toBe(404);
    expect((await app.inject({ method: "PATCH", url: `/plans/${plan.id}`, headers: h(b), payload: { name: "x" } })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: `/plans/${plan.id}`, headers: h(b) })).statusCode).toBe(404);
    expect((await app.inject({ url: "/plans", headers: h(b) })).json().some((p: any) => p.id === plan.id)).toBe(false);
    // a can't add b's recipe to a's plan
    const add = await app.inject({ method: "POST", url: `/plans/${plan.id}/items`, headers: h(a), payload: { recipeId: theirs.id } });
    expect(add.statusCode).toBe(404);
    expect((await app.inject({ url: `/recipes/${theirs.id}/plans`, headers: h(a) })).statusCode).toBe(404);
  });

  it("deleting a recipe removes it from plans; deleting a plan keeps recipes", async () => {
    const r1 = await mkRecipe(a, "Gravy");
    const r2 = await mkRecipe(a, "Stuffing");
    const plan = (await mkPlan(a, { name: "Cascade" })).json();
    for (const r of [r1, r2]) await app.inject({ method: "POST", url: `/plans/${plan.id}/items`, headers: h(a), payload: { recipeId: r.id } });
    await app.inject({ method: "DELETE", url: `/recipes/${r1.id}`, headers: h(a) });
    const after = (await app.inject({ url: `/plans/${plan.id}`, headers: h(a) })).json();
    expect(after.items.map((i: any) => i.recipe.title)).toEqual(["Stuffing"]);
    expect((await app.inject({ method: "DELETE", url: `/plans/${plan.id}`, headers: h(a) })).statusCode).toBe(204);
    expect((await app.inject({ url: `/recipes/${r2.id}`, headers: h(a) })).statusCode).toBe(200);
  });
});
