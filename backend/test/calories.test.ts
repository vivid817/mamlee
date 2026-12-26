import { beforeAll, describe, expect, it, vi } from "vitest";

const estimate = vi.fn(async () => ({ caloriesTotal: 800, caloriesPerServing: 400 }));
const genFromText = vi.fn(async (req: { title: string; servings?: number }) => ({
  title: req.title, description: "", cuisine: "", servings: req.servings ?? 4, timeMinutes: null,
  ingredients: [{ name: "egg", quantity: "1", unit: "", note: "" }], steps: [{ text: "Cook." }], tags: [],
}));
vi.mock("../src/ai.js", async (orig) => ({
  ...(await orig<typeof import("../src/ai.js")>()),
  estimateCalories: (...args: unknown[]) => (estimate as any)(...args),
  generateRecipeFromText: (req: any) => genFromText(req),
}));
vi.mock("../src/config.js", async (orig) => {
  const actual = await orig<typeof import("../src/config.js")>();
  return { ...actual, config: { ...actual.config, autoEstimateCaloriesLimit: 2 } };
});
vi.mock("../src/images.js", async (orig) => ({
  ...(await orig<typeof import("../src/images.js")>()),
  // Pictures are auto-generated too; make it fail fast and harmlessly so it
  // doesn't interfere with calorie assertions below.
  generateDishImage: vi.fn(async () => { throw new Error("no picture in this test"); }),
}));

import { buildApp } from "../src/app.js";

let app: Awaited<ReturnType<typeof buildApp>>;
const h = (t: string) => ({ authorization: `Bearer ${t}` });
const register = async (email: string) =>
  (await app.inject({ method: "POST", url: "/auth/register", payload: { email, password: "password123", displayName: "U" } })).json().token as string;
const createManual = async (t: string, title: string) =>
  (await app.inject({ method: "POST", url: "/recipes", headers: h(t), payload: {
    title, description: "", cuisine: "", servings: 2,
    ingredients: [{ name: "egg", quantity: "1", unit: "" }], steps: [{ text: "Cook." }],
  } })).json();

beforeAll(async () => {
  app = await buildApp();
});

describe("auto-estimated calories on recipe creation", () => {
  it("auto-estimates calories for the first N recipes, then stops", async () => {
    const t = await register("cal-a@example.com");
    estimate.mockClear();

    const first = await createManual(t, "First");
    expect(first.caloriesTotal).toBe(800);
    expect(first.caloriesPerServing).toBe(400);

    const second = await createManual(t, "Second");
    expect(second.caloriesTotal).toBe(800);

    // Limit is 2 for this test; the third recipe gets no auto-estimate.
    const third = await createManual(t, "Third");
    expect(third.caloriesTotal).toBeNull();
    expect(third.caloriesPerServing).toBeNull();
    expect(estimate).toHaveBeenCalledTimes(2);
  });

  it("is per-user: each user gets their own quota", async () => {
    const t1 = await register("cal-b@example.com");
    const t2 = await register("cal-c@example.com");
    estimate.mockClear();
    const r1 = await createManual(t1, "User1 recipe");
    const r2 = await createManual(t2, "User2 recipe");
    expect(r1.caloriesTotal).toBe(800);
    expect(r2.caloriesTotal).toBe(800);
    expect(estimate).toHaveBeenCalledTimes(2);
  });

  it("does not grant extra estimates when a recipe is deleted", async () => {
    const t = await register("cal-d@example.com");
    const r1 = await createManual(t, "One");
    const r2 = await createManual(t, "Two");
    expect(r1.caloriesTotal).toBe(800);
    expect(r2.caloriesTotal).toBe(800);
    await app.inject({ method: "DELETE", url: `/recipes/${r1.id}`, headers: h(t) });
    await app.inject({ method: "DELETE", url: `/recipes/${r2.id}`, headers: h(t) });
    const r3 = await createManual(t, "Three");
    expect(r3.caloriesTotal).toBeNull();
  });

  it("leaves the recipe without an estimate when it fails, without losing the quota slot", async () => {
    const t = await register("cal-e@example.com");
    estimate.mockRejectedValueOnce(new Error("boom"));
    const r = await createManual(t, "Flaky");
    expect(r.caloriesTotal).toBeNull();
    expect(r.title).toBe("Flaky");
  });
});

describe("POST /recipes/:id/calories", () => {
  it("estimates calories on demand and can be called again to re-estimate", async () => {
    const t = await register("cal-f@example.com");
    // Exhaust the auto quota first so creation doesn't also call estimate.
    await createManual(t, "Burn1");
    await createManual(t, "Burn2");
    estimate.mockClear();

    const r = await createManual(t, "Manual");
    expect(r.caloriesTotal).toBeNull();

    const res = await app.inject({ method: "POST", url: `/recipes/${r.id}/calories`, headers: h(t) });
    expect(res.statusCode).toBe(201);
    expect(res.json().caloriesTotal).toBe(800);

    estimate.mockResolvedValueOnce({ caloriesTotal: 900, caloriesPerServing: 450 });
    const again = await app.inject({ method: "POST", url: `/recipes/${r.id}/calories`, headers: h(t) });
    expect(again.json().caloriesPerServing).toBe(450);
  });

  it("404s for another user's recipe and does not call the AI", async () => {
    const t1 = await register("cal-g@example.com");
    const t2 = await register("cal-h@example.com");
    const r = await createManual(t1, "Mine");
    estimate.mockClear();
    const res = await app.inject({ method: "POST", url: `/recipes/${r.id}/calories`, headers: h(t2) });
    expect(res.statusCode).toBe(404);
    expect(estimate).not.toHaveBeenCalled();
  });
});

describe("POST /plans/:id/items/generate", () => {
  it("also auto-estimates calories for the recipe it creates", async () => {
    const t = await register("cal-i@example.com");
    estimate.mockClear();
    const plan = (await app.inject({ method: "POST", url: "/plans", headers: h(t), payload: { name: "Xmas" } })).json();
    const res = await app.inject({
      method: "POST", url: `/plans/${plan.id}/items/generate`, headers: h(t),
      payload: { title: "Roast potatoes" },
    });
    expect(res.statusCode).toBe(201);
    const { recipeId } = res.json();
    const recipe = (await app.inject({ url: `/recipes/${recipeId}`, headers: h(t) })).json();
    expect(recipe.caloriesTotal).toBe(800);
    expect(recipe.caloriesPerServing).toBe(400);
    expect(estimate).toHaveBeenCalledTimes(1);
  });
});
