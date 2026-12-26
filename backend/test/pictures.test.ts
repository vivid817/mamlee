import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";

const genImage = vi.fn(async () =>
  sharp({ create: { width: 64, height: 64, channels: 3, background: "#b5651d" } }).png().toBuffer());
vi.mock("../src/images.js", async (orig) => ({
  ...(await orig<typeof import("../src/images.js")>()),
  generateDishImage: (...args: unknown[]) => (genImage as any)(...args),
}));
// This file tests the manual "generate picture" endpoint in isolation, so recipes
// created via mk() below must not also get an auto-generated picture on creation.
vi.mock("../src/config.js", async (orig) => {
  const actual = await orig<typeof import("../src/config.js")>();
  return { ...actual, config: { ...actual.config, autoGeneratePictureLimit: 0 } };
});

import { buildApp } from "../src/app.js";
import { buildDishPrompt } from "../src/images.js";

let app: Awaited<ReturnType<typeof buildApp>>;
let a: string;
let b: string;
const h = (t: string) => ({ authorization: `Bearer ${t}` });
const mk = async (t: string, title: string) =>
  (await app.inject({ method: "POST", url: "/recipes", headers: h(t), payload: {
    title, description: "Crispy and golden", cuisine: "British", servings: 4,
    ingredients: [{ name: "potatoes", quantity: "1", unit: "kg" }], steps: [{ text: "Roast." }],
  } })).json();

beforeAll(async () => {
  app = await buildApp();
  const reg = async (email: string) =>
    (await app.inject({ method: "POST", url: "/auth/register", payload: { email, password: "password123", displayName: "U" } })).json().token as string;
  a = await reg("pic-a@example.com");
  b = await reg("pic-b@example.com");
});

describe("POST /recipes/:id/photos/generate", () => {
  it("adds an AI picture as the cover of a recipe without photos", async () => {
    const r = await mk(a, "Roast potatoes");
    const res = await app.inject({ method: "POST", url: `/recipes/${r.id}/photos/generate`, headers: h(a) });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.photos).toHaveLength(1);
    expect(body.photos[0].source).toBe("ai");
    expect(body.coverPhotoUrl).toBe(body.photos[0].url);
    expect(genImage).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Roast potatoes", cuisine: "British", ingredients: [expect.objectContaining({ name: "potatoes" })] }),
      expect.any(String),
    );
    const served = await app.inject({ url: body.photos[0].url });
    expect(served.headers["content-type"]).toBe("image/jpeg");
  });

  it("refuses when the recipe already has a picture, and for other users", async () => {
    const r = await mk(a, "Gravy");
    await app.inject({ method: "POST", url: `/recipes/${r.id}/photos/generate`, headers: h(a) });
    genImage.mockClear();
    const again = await app.inject({ method: "POST", url: `/recipes/${r.id}/photos/generate`, headers: h(a) });
    expect(again.statusCode).toBe(409);
    const other = await app.inject({ method: "POST", url: `/recipes/${(await mk(a, "Stuffing")).id}/photos/generate`, headers: h(b) });
    expect(other.statusCode).toBe(404);
    expect(genImage).not.toHaveBeenCalled();
  });

  it("blocks a second request while one is in progress", async () => {
    const r = await mk(a, "Trifle");
    let release!: () => void;
    genImage.mockImplementationOnce(() => new Promise((res) => {
      release = () => res(sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).png().toBuffer() as any);
    }) as any);
    const first = app.inject({ method: "POST", url: `/recipes/${r.id}/photos/generate`, headers: h(a) });
    await new Promise((res) => setTimeout(res, 50));
    const second = await app.inject({ method: "POST", url: `/recipes/${r.id}/photos/generate`, headers: h(a) });
    expect(second.statusCode).toBe(409);
    release();
    expect((await first).statusCode).toBe(201);
  });

  it("saves nothing when generation fails", async () => {
    const r = await mk(a, "Sprouts");
    genImage.mockRejectedValueOnce(new Error("boom"));
    expect((await app.inject({ method: "POST", url: `/recipes/${r.id}/photos/generate`, headers: h(a) })).statusCode).toBe(500);
    expect((await app.inject({ url: `/recipes/${r.id}`, headers: h(a) })).json().photos).toHaveLength(0);
  });
});

describe("buildDishPrompt", () => {
  it("describes the dish and bounds untrusted text", () => {
    const p = buildDishPrompt({ title: "Roast potatoes", cuisine: "British", ingredients: [{ name: "potatoes" }, { name: "goose fat" }] });
    expect(p).toContain('Dish: "Roast potatoes"');
    expect(p).toContain("Main ingredients: potatoes, goose fat.");
    expect(p).toContain("no text");
    expect(buildDishPrompt({ title: "x".repeat(5000) }).length).toBeLessThan(800);
  });
});
