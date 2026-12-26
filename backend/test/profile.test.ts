import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

let app: Awaited<ReturnType<typeof buildApp>>;
const h = (t: string) => ({ authorization: `Bearer ${t}` });
const register = async (email: string, displayName: string) => {
  const r = (await app.inject({ method: "POST", url: "/auth/register", payload: { email, password: "password123", displayName } })).json();
  return { token: r.token as string, id: r.user.id as string };
};
const createRecipe = async (t: string, title: string, extra: Record<string, unknown> = {}) =>
  (await app.inject({ method: "POST", url: "/recipes", headers: h(t), payload: {
    title, description: "", cuisine: "", servings: 2,
    ingredients: [{ name: "egg", quantity: "1", unit: "" }], steps: [{ text: "Cook." }],
    ...extra,
  } })).json();

beforeAll(async () => {
  app = await buildApp();
});

describe("GET /users/:id", () => {
  it("shows the user's public recipes but not their private ones", async () => {
    const alice = await register("profile-alice@example.com", "Alice2");
    const bob = await register("profile-bob@example.com", "Bob2");
    await createRecipe(alice.token, "Public dish");
    await createRecipe(alice.token, "Private dish", { visibility: "private" });

    const profile = (await app.inject({ url: `/users/${alice.id}`, headers: h(bob.token) })).json();
    const titles = profile.recipes.map((r: any) => r.title);
    expect(titles).toContain("Public dish");
    expect(titles).not.toContain("Private dish");
    expect(profile.isSelf).toBe(false);
  });

  it("marks isSelf true and never exposes email", async () => {
    const alice = await register("profile-carol@example.com", "Carol2");
    const profile = (await app.inject({ url: `/users/${alice.id}`, headers: h(alice.token) })).json();
    expect(profile.isSelf).toBe(true);
    expect(profile.isFollowing).toBe(false);
    expect(JSON.stringify(profile)).not.toContain("profile-carol@example.com");
  });

  it("404s for a nonexistent user", async () => {
    const alice = await register("profile-dave@example.com", "Dave2");
    expect((await app.inject({ url: "/users/does-not-exist", headers: h(alice.token) })).statusCode).toBe(404);
  });

  it("requires authentication", async () => {
    const alice = await register("profile-erin@example.com", "Erin2");
    expect((await app.inject({ url: `/users/${alice.id}` })).statusCode).toBe(401);
  });
});
