import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";

const genImage = vi.fn(async () =>
  sharp({ create: { width: 32, height: 32, channels: 3, background: "#e2572b" } }).png().toBuffer());
vi.mock("../src/images.js", async (orig) => ({
  ...(await orig<typeof import("../src/images.js")>()),
  generateDishImage: (...args: unknown[]) => (genImage as any)(...args),
}));
vi.mock("../src/config.js", async (orig) => {
  const actual = await orig<typeof import("../src/config.js")>();
  return { ...actual, config: { ...actual.config, autoGeneratePictureLimit: 2 } };
});
vi.mock("../src/ai.js", async (orig) => ({
  ...(await orig<typeof import("../src/ai.js")>()),
  generateRecipeFromImage: vi.fn(async () => ({
    title: "Photo dish", description: "", cuisine: "", servings: 2, timeMinutes: null,
    ingredients: [{ name: "egg", quantity: "1", unit: "", note: "" }],
    steps: [{ text: "Cook." }], tags: [], confidence: 0.8, caveats: [],
  })),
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

describe("auto-generated pictures on recipe creation", () => {
  it("auto-generates a picture for the first N recipes without photos, then stops", async () => {
    const t = await register("auto-a@example.com");
    genImage.mockClear();

    const first = await createManual(t, "First");
    expect(first.photos).toHaveLength(1);
    expect(first.photos[0].source).toBe("ai");
    expect(first.coverPhotoUrl).toBe(first.photos[0].url);

    const second = await createManual(t, "Second");
    expect(second.photos).toHaveLength(1);

    // Limit is 2 for this test; the third recipe gets no auto-generated picture.
    const third = await createManual(t, "Third");
    expect(third.photos).toHaveLength(0);
    expect(genImage).toHaveBeenCalledTimes(2);
  });

  it("does not auto-generate when the client already attached a photo", async () => {
    const t = await register("auto-b@example.com");
    genImage.mockClear();
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } }).png().toBuffer();
    const boundary = "----autogenboundary";
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`),
      png,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const upload = await app.inject({
      method: "POST", url: "/recipes/generate", payload: body,
      headers: { authorization: `Bearer ${t}`, "content-type": `multipart/form-data; boundary=${boundary}` },
    });
    const photoId = upload.json().photo.id as string;
    const r = await app.inject({ method: "POST", url: "/recipes", headers: h(t), payload: {
      title: "Already has a photo", servings: 2,
      ingredients: [{ name: "egg", quantity: "1", unit: "" }], steps: [{ text: "Cook." }],
      photoIds: [photoId],
    } }).then((res) => res.json());
    expect(r.photos).toHaveLength(1);
    expect(r.photos[0].source).toBe("upload");
    expect(genImage).not.toHaveBeenCalled();
  });

  it("is per-user: each user gets their own quota", async () => {
    const t1 = await register("auto-c@example.com");
    const t2 = await register("auto-d@example.com");
    genImage.mockClear();
    const r1 = await createManual(t1, "User1 recipe");
    const r2 = await createManual(t2, "User2 recipe");
    expect(r1.photos).toHaveLength(1);
    expect(r2.photos).toHaveLength(1);
    expect(genImage).toHaveBeenCalledTimes(2);
  });

  it("does not grant extra generations when a recipe is deleted", async () => {
    const t = await register("auto-e@example.com");
    const r1 = await createManual(t, "One");
    const r2 = await createManual(t, "Two");
    expect(r1.photos).toHaveLength(1);
    expect(r2.photos).toHaveLength(1);
    await app.inject({ method: "DELETE", url: `/recipes/${r1.id}`, headers: h(t) });
    await app.inject({ method: "DELETE", url: `/recipes/${r2.id}`, headers: h(t) });
    const r3 = await createManual(t, "Three");
    expect(r3.photos).toHaveLength(0);
  });

  it("leaves the recipe without a picture when generation fails, without losing the quota slot", async () => {
    const t = await register("auto-f@example.com");
    genImage.mockRejectedValueOnce(new Error("boom"));
    const r = await createManual(t, "Flaky");
    expect(r.photos).toHaveLength(0);
    // The recipe itself is still created successfully.
    expect(r.title).toBe("Flaky");
  });
});
