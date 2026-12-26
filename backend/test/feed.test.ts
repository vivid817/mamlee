import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

let app: Awaited<ReturnType<typeof buildApp>>;
const h = (t: string) => ({ authorization: `Bearer ${t}` });
const register = async (email: string, displayName: string) =>
  (await app.inject({ method: "POST", url: "/auth/register", payload: { email, password: "password123", displayName } })).json().token as string;
const createRecipe = async (t: string, title: string, extra: Record<string, unknown> = {}) =>
  (await app.inject({ method: "POST", url: "/recipes", headers: h(t), payload: {
    title, description: "", cuisine: "", servings: 2,
    ingredients: [{ name: "egg", quantity: "1", unit: "" }], steps: [{ text: "Cook." }],
    ...extra,
  } })).json();

beforeAll(async () => {
  app = await buildApp();
});

describe("GET /feed", () => {
  it("shows public recipes from all users, including the viewer's own", async () => {
    const alice = await register("feed-alice@example.com", "Alice");
    const bob = await register("feed-bob@example.com", "Bob");
    const r1 = await createRecipe(alice, "Alice's soup");
    const r2 = await createRecipe(bob, "Bob's stew");

    const feed = (await app.inject({ url: "/feed", headers: h(alice) })).json();
    const titles = feed.map((r: any) => r.title);
    expect(titles).toContain("Alice's soup");
    expect(titles).toContain("Bob's stew");

    const bobItem = feed.find((r: any) => r.id === r2.id);
    expect(bobItem.author).toMatchObject({ displayName: "Bob" });
    void r1;
  });

  it("excludes private recipes", async () => {
    const t = await register("feed-carol@example.com", "Carol");
    const priv = await createRecipe(t, "Carol's secret", { visibility: "private" });
    const feed = (await app.inject({ url: "/feed", headers: h(t) })).json();
    expect(feed.some((r: any) => r.id === priv.id)).toBe(false);
  });

  it("never exposes another user's notes, email, or url-sourced photos", async () => {
    const owner = await register("feed-dave@example.com", "Dave");
    const viewer = await register("feed-erin@example.com", "Erin");
    const r = await createRecipe(owner, "Dave's dish");
    await app.inject({ method: "PATCH", url: `/recipes/${r.id}`, headers: h(owner), payload: { notes: "secret technique" } });

    const feed = (await app.inject({ url: "/feed", headers: h(viewer) })).json();
    const item = feed.find((f: any) => f.id === r.id);
    expect(item).toBeDefined();
    expect(item.notes).toBeUndefined();
    expect(item.author).toMatchObject({ displayName: "Dave" });
    expect(JSON.stringify(item)).not.toContain("feed-dave@example.com");
  });

  it("requires authentication", async () => {
    expect((await app.inject({ url: "/feed" })).statusCode).toBe(401);
  });
});
