import { beforeAll, describe, expect, it, vi } from "vitest";

const gen = vi.fn(async (req: { title: string; servings?: number }) => ({
  title: req.title, description: "A simple version.", cuisine: "British", servings: req.servings ?? 4, timeMinutes: 40,
  ingredients: [{ name: "potatoes", quantity: "1", unit: "kg", note: "" }],
  steps: [{ text: "Roast until golden." }], tags: ["christmas"],
}));
vi.mock("../src/ai.js", async (orig) => ({
  ...(await orig<typeof import("../src/ai.js")>()),
  generateRecipeFromText: (req: any) => gen(req),
}));

import { buildApp } from "../src/app.js";

let app: Awaited<ReturnType<typeof buildApp>>;
let a: string;
let b: string;
const h = (t: string) => ({ authorization: `Bearer ${t}` });

beforeAll(async () => {
  app = await buildApp();
  const reg = async (email: string) =>
    (await app.inject({ method: "POST", url: "/auth/register", payload: { email, password: "password123", displayName: "U" } })).json().token as string;
  a = await reg("gen-a@example.com");
  b = await reg("gen-b@example.com");
});

describe("POST /plans/:id/items/generate", () => {
  it("creates a recipe in the book and adds it to the plan under the course", async () => {
    const plan = (await app.inject({ method: "POST", url: "/plans", headers: h(a), payload: { name: "Xmas" } })).json();
    const res = await app.inject({
      method: "POST", url: `/plans/${plan.id}/items/generate`, headers: h(a),
      payload: { title: "Roast potatoes", description: "crispy, goose fat", course: "side" },
    });
    expect(res.statusCode).toBe(201);
    const { plan: updated, recipeId } = res.json();
    expect(gen).toHaveBeenCalledWith(expect.objectContaining({ title: "Roast potatoes", description: "crispy, goose fat", course: "side" }));
    expect(updated.items).toHaveLength(1);
    expect(updated.items[0]).toMatchObject({ course: "side", recipe: { id: recipeId, title: "Roast potatoes" } });

    const recipe = (await app.inject({ url: `/recipes/${recipeId}`, headers: h(a) })).json();
    expect(recipe).toMatchObject({ title: "Roast potatoes", canRevert: true, visibility: "private" });
    expect((await app.inject({ url: "/recipes", headers: h(a) })).json().some((r: any) => r.id === recipeId)).toBe(true);
  });

  it("validates input and does not call the AI for another user's plan", async () => {
    const plan = (await app.inject({ method: "POST", url: "/plans", headers: h(a), payload: { name: "Mine" } })).json();
    gen.mockClear();
    const other = await app.inject({ method: "POST", url: `/plans/${plan.id}/items/generate`, headers: h(b), payload: { title: "Soup" } });
    expect(other.statusCode).toBe(404);
    const blank = await app.inject({ method: "POST", url: `/plans/${plan.id}/items/generate`, headers: h(a), payload: { title: "  " } });
    expect(blank.statusCode).toBe(400);
    const badCourse = await app.inject({ method: "POST", url: `/plans/${plan.id}/items/generate`, headers: h(a), payload: { title: "Soup", course: "brunch" } });
    expect(badCourse.statusCode).toBe(400);
    expect(gen).not.toHaveBeenCalled();
    expect((await app.inject({ url: "/recipes", headers: h(b) })).json()).toHaveLength(0);
  });

  it("saves nothing when the AI fails", async () => {
    const plan = (await app.inject({ method: "POST", url: "/plans", headers: h(a), payload: { name: "Fail" } })).json();
    const before = (await app.inject({ url: "/recipes", headers: h(a) })).json().length;
    gen.mockRejectedValueOnce(new Error("boom"));
    const res = await app.inject({ method: "POST", url: `/plans/${plan.id}/items/generate`, headers: h(a), payload: { title: "Trifle" } });
    expect(res.statusCode).toBe(500);
    expect((await app.inject({ url: "/recipes", headers: h(a) })).json()).toHaveLength(before);
    expect((await app.inject({ url: `/plans/${plan.id}`, headers: h(a) })).json().items).toHaveLength(0);
  });
});
