import { expect, it } from "vitest";
import { buildApp } from "../src/app.js";

// Uses the real image module with no OPENAI_API_KEY configured.
it("returns 503 with a clear message when no OpenAI key is configured", async () => {
  const app = await buildApp();
  const t = (await app.inject({ method: "POST", url: "/auth/register", payload: { email: "nokey@example.com", password: "password123", displayName: "N" } })).json().token;
  const r = (await app.inject({ method: "POST", url: "/recipes", headers: { authorization: `Bearer ${t}` }, payload: {
    title: "Soup", servings: 2, ingredients: [{ name: "water", quantity: "1" }], steps: [{ text: "Boil." }] } })).json();
  const res = await app.inject({ method: "POST", url: `/recipes/${r.id}/photos/generate`, headers: { authorization: `Bearer ${t}` } });
  expect(res.statusCode).toBe(503);
  expect(res.json().error).toMatch(/OPENAI_API_KEY/);
});
