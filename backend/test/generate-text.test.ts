import { beforeAll, describe, expect, it, vi } from "vitest";

const gen = vi.fn(async (req: { title: string; servings?: number }) => ({
  title: `Classic ${req.title}`, description: "Simple.", cuisine: "Italian", servings: req.servings ?? 4, timeMinutes: 30,
  ingredients: [{ name: "spaghetti", quantity: "400", unit: "g", note: "" }],
  steps: [{ text: "Boil." }], tags: ["pasta"],
}));
vi.mock("../src/ai.js", async (orig) => ({
  ...(await orig<typeof import("../src/ai.js")>()),
  generateRecipeFromText: (req: any) => gen(req),
}));

import { buildApp } from "../src/app.js";

let app: Awaited<ReturnType<typeof buildApp>>;
let t: string;
const h = () => ({ authorization: `Bearer ${t}` });

beforeAll(async () => {
  app = await buildApp();
  t = (await app.inject({ method: "POST", url: "/auth/register", payload: { email: "text@example.com", password: "password123", displayName: "T" } })).json().token;
});

describe("POST /recipes/generate-from-text", () => {
  it("writes a recipe and saves it to the book with a revertable original", async () => {
    const res = await app.inject({ method: "POST", url: "/recipes/generate-from-text", headers: h(), payload: { title: "carbonara", description: "no cream" } });
    expect(res.statusCode).toBe(201);
    const r = res.json();
    expect(gen).toHaveBeenCalledWith({ title: "carbonara", description: "no cream" });
    expect(r).toMatchObject({ title: "Classic carbonara", canRevert: true, photos: [], visibility: "private" });
    expect((await app.inject({ url: "/recipes", headers: h() })).json().map((x: any) => x.id)).toContain(r.id);
  });

  it("validates input before calling the AI", async () => {
    gen.mockClear();
    for (const payload of [{ title: "" }, { title: "x".repeat(121) }, { title: "ok", extra: 1 }, {}]) {
      expect((await app.inject({ method: "POST", url: "/recipes/generate-from-text", headers: h(), payload })).statusCode).toBe(400);
    }
    expect((await app.inject({ method: "POST", url: "/recipes/generate-from-text", payload: { title: "x" } })).statusCode).toBe(401);
    expect(gen).not.toHaveBeenCalled();
  });

  it("saves nothing when the AI fails", async () => {
    const before = (await app.inject({ url: "/recipes", headers: h() })).json().length;
    gen.mockRejectedValueOnce(new Error("boom"));
    expect((await app.inject({ method: "POST", url: "/recipes/generate-from-text", headers: h(), payload: { title: "risotto" } })).statusCode).toBe(500);
    expect((await app.inject({ url: "/recipes", headers: h() })).json()).toHaveLength(before);
  });
});
