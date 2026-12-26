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

describe("GET /feed?scope=following", () => {
  it("shows only public recipes from followed users", async () => {
    const alice = await register("scope-alice@example.com", "AliceS");
    const bob = await register("scope-bob@example.com", "BobS");
    const carol = await register("scope-carol@example.com", "CarolS");
    await createRecipe(bob.token, "Bob's public dish");
    await createRecipe(carol.token, "Carol's public dish");

    const beforeFollow = (await app.inject({ url: "/feed?scope=following", headers: h(alice.token) })).json();
    expect(beforeFollow.some((r: any) => r.title === "Bob's public dish")).toBe(false);

    await app.inject({ method: "POST", url: `/users/${bob.id}/follow`, headers: h(alice.token) });
    const afterFollow = (await app.inject({ url: "/feed?scope=following", headers: h(alice.token) })).json();
    expect(afterFollow.some((r: any) => r.title === "Bob's public dish")).toBe(true);
    expect(afterFollow.some((r: any) => r.title === "Carol's public dish")).toBe(false);
  });

  it("defaults to explore (all public recipes) when scope is omitted", async () => {
    const alice = await register("scope-erin@example.com", "ErinS");
    const bob = await register("scope-frank@example.com", "FrankS");
    await createRecipe(bob.token, "Frank's dish for explore");
    const feed = (await app.inject({ url: "/feed", headers: h(alice.token) })).json();
    expect(feed.some((r: any) => r.title === "Frank's dish for explore")).toBe(true);
  });

  it("rejects an invalid scope value", async () => {
    const alice = await register("scope-george@example.com", "GeorgeS");
    const res = await app.inject({ url: "/feed?scope=bogus", headers: h(alice.token) });
    expect(res.statusCode).toBe(400);
  });
});
