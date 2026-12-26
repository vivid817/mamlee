import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../src/ai.js", async (orig) => {
  const actual = await orig<typeof import("../src/ai.js")>();
  return {
    ...actual,
    generateRecipeFromImage: vi.fn(async () => ({
      title: "Tomato Pasta", description: "Simple pasta", cuisine: "Italian", servings: 2, timeMinutes: 25,
      ingredients: [{ name: "spaghetti", quantity: "200", unit: "g", note: "" }, { name: "tomato", quantity: "4", unit: "", note: "" }],
      steps: [{ text: "Boil pasta." }, { text: "Make sauce." }],
      tags: ["pasta"], confidence: 0.8, caveats: ["Spices unknown"],
    })),
    optimizeRecipe: vi.fn(async (r: any) => ({ recipe: { ...r, title: r.title + " (Light)" }, changes: ["Less oil"] })),
  };
});

import { buildApp } from "../src/app.js";
import { isPrivateAddress } from "../src/safeFetch.js";

let app: Awaited<ReturnType<typeof buildApp>>;
let token: string;
let token2: string;

const png = () => sharp({ create: { width: 40, height: 30, channels: 3, background: "#c33" } }).png().toBuffer();

function multipartBody(file: Buffer, t: string, filename = "a.png", type = "image/png") {
  const boundary = "----testboundary";
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`);
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { payload: Buffer.concat([head, file, tail]), headers: { authorization: `Bearer ${t}`, "content-type": `multipart/form-data; boundary=${boundary}` } };
}

const authz = (t: string) => ({ authorization: `Bearer ${t}` });
const recipeBody = {
  title: "Soup", servings: 2,
  ingredients: [{ name: "water", quantity: "1", unit: "l" }],
  steps: [{ text: "Boil." }],
};

beforeAll(async () => {
  app = await buildApp();
  const reg = async (email: string) =>
    (await app.inject({ method: "POST", url: "/auth/register", payload: { email, password: "password123", displayName: "U" } })).json().token as string;
  token = await reg("a@example.com");
  token2 = await reg("b@example.com");
});

describe("auth", () => {
  it("rejects duplicates, bad logins and missing tokens", async () => {
    const dup = await app.inject({ method: "POST", url: "/auth/register", payload: { email: "A@example.com", password: "password123", displayName: "x" } });
    expect(dup.statusCode).toBe(409);
    const bad = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "a@example.com", password: "wrongpass1" } });
    expect(bad.statusCode).toBe(401);
    const ok = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "a@example.com", password: "password123" } });
    expect(ok.statusCode).toBe(200);
    expect((await app.inject({ url: "/recipes" })).statusCode).toBe(401);
  });
  it("rejects short passwords", async () => {
    const r = await app.inject({ method: "POST", url: "/auth/register", payload: { email: "c@example.com", password: "short", displayName: "x" } });
    expect(r.statusCode).toBe(400);
  });
});

describe("generate -> save -> edit -> optimize -> revert", () => {
  it("runs the whole flow with photos", async () => {
    const gen = await app.inject({ method: "POST", url: "/recipes/generate", ...multipartBody(await png(), token) });
    expect(gen.statusCode).toBe(200);
    const { draft, photo } = gen.json();
    expect(draft.title).toBe("Tomato Pasta");
    expect(photo.url).toMatch(/^\/photos\/.+\.jpg$/);

    const served = await app.inject({ url: photo.url });
    expect(served.statusCode).toBe(200);
    expect(served.headers["content-type"]).toBe("image/jpeg");

    const { confidence, caveats, ...content } = draft;
    const save = await app.inject({ method: "POST", url: "/recipes", headers: authz(token), payload: { ...content, photoIds: [photo.id], isAiGenerated: true } });
    expect(save.statusCode).toBe(201);
    const saved = save.json();
    expect(saved.photos).toHaveLength(1);
    expect(saved.coverPhotoUrl).toBe(photo.url);
    expect(saved.canRevert).toBe(true);

    // photo can't be attached twice
    const again = await app.inject({ method: "POST", url: "/recipes", headers: authz(token), payload: { ...recipeBody, photoIds: [photo.id] } });
    expect(again.statusCode).toBe(400);

    const edit = await app.inject({ method: "PATCH", url: `/recipes/${saved.id}`, headers: authz(token), payload: { title: "My Pasta", notes: "Use less salt", favorite: true } });
    expect(edit.json()).toMatchObject({ title: "My Pasta", notes: "Use less salt", favorite: true });

    const opt = await app.inject({ method: "POST", url: `/recipes/${saved.id}/optimize`, headers: authz(token), payload: { goal: "healthier" } });
    expect(opt.statusCode).toBe(200);
    expect(opt.json().recipe.title).toBe("My Pasta (Light)");
    // optimize is a proposal only
    expect((await app.inject({ url: `/recipes/${saved.id}`, headers: authz(token) })).json().title).toBe("My Pasta");

    const badOpt = await app.inject({ method: "POST", url: `/recipes/${saved.id}/optimize`, headers: authz(token), payload: { goal: "scale_servings" } });
    expect(badOpt.statusCode).toBe(400);

    const rev = await app.inject({ method: "POST", url: `/recipes/${saved.id}/revert`, headers: authz(token) });
    expect(rev.json().title).toBe("Tomato Pasta");
    expect(rev.json().notes).toBe("Use less salt"); // notes are kept

    const search = await app.inject({ url: "/recipes?q=SPAGHETTI", headers: authz(token) });
    expect(search.json()).toHaveLength(1);
    expect((await app.inject({ url: "/recipes?q=nothing-here", headers: authz(token) })).json()).toHaveLength(0);
    expect((await app.inject({ url: "/recipes?favorite=true", headers: authz(token) })).json()).toHaveLength(1);
  });

  it("rejects a non-image upload", async () => {
    const res = await app.inject({ method: "POST", url: "/recipes/generate", ...multipartBody(Buffer.from("not an image"), token, "a.txt", "text/plain") });
    expect(res.statusCode).toBe(400);
  });

  it("gives a clear message for HEIC uploads (unsupported by the image decoder)", async () => {
    const heic = Buffer.alloc(32);
    heic.writeUInt32BE(20, 0);
    heic.write("ftyp", 4, "ascii");
    heic.write("heic", 8, "ascii");
    const res = await app.inject({ method: "POST", url: "/recipes/generate", ...multipartBody(heic, token, "photo.heic", "image/heic") });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/HEIC/);
  });
});

describe("ownership", () => {
  it("allows viewing a public recipe, but blocks edits, deletes, and photos from another user", async () => {
    const mine = (await app.inject({ method: "POST", url: "/recipes", headers: authz(token), payload: recipeBody })).json();
    expect(mine.visibility).toBe("public"); // recipes are public by default
    const h = authz(token2);
    const viewed = await app.inject({ url: `/recipes/${mine.id}`, headers: h });
    expect(viewed.statusCode).toBe(200);
    expect(viewed.json()).toMatchObject({ isOwner: false, notes: "" }); // another user's notes are never exposed
    expect((await app.inject({ method: "PATCH", url: `/recipes/${mine.id}`, headers: h, payload: { title: "hacked" } })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: `/recipes/${mine.id}`, headers: h })).statusCode).toBe(404);
    expect((await app.inject({ method: "POST", url: `/recipes/${mine.id}/photos`, ...multipartBody(await png(), token2) })).statusCode).toBe(404);
    // "My recipes" (GET /recipes) still only lists the caller's own recipes, never another user's.
    expect((await app.inject({ url: "/recipes", headers: h })).json()).toHaveLength(0);
  });
  it("hides a private recipe entirely from another user", async () => {
    const mine = (await app.inject({
      method: "POST", url: "/recipes", headers: authz(token), payload: { ...recipeBody, visibility: "private" },
    })).json();
    expect(mine.visibility).toBe("private");
    const h = authz(token2);
    expect((await app.inject({ url: `/recipes/${mine.id}`, headers: h })).statusCode).toBe(404);
    // The owner can still view and edit their own private recipe.
    expect((await app.inject({ url: `/recipes/${mine.id}`, headers: authz(token) })).statusCode).toBe(200);
  });
  it("rejects unknown fields on update", async () => {
    const mine = (await app.inject({ method: "POST", url: "/recipes", headers: authz(token), payload: recipeBody })).json();
    const res = await app.inject({ method: "PATCH", url: `/recipes/${mine.id}`, headers: authz(token), payload: { userId: "someone-else" } });
    expect(res.statusCode).toBe(400);
  });
});

describe("photos", () => {
  it("adds, sets cover, and deletes photos", async () => {
    const r = (await app.inject({ method: "POST", url: "/recipes", headers: authz(token), payload: recipeBody })).json();
    const h = authz(token);
    const a = (await app.inject({ method: "POST", url: `/recipes/${r.id}/photos`, ...multipartBody(await png(), token) })).json();
    expect(a.coverPhotoUrl).toBe(a.photos[0].url);
    const b = (await app.inject({ method: "POST", url: `/recipes/${r.id}/photos`, ...multipartBody(await png(), token) })).json();
    expect(b.photos).toHaveLength(2);
    const cover = (await app.inject({ method: "PUT", url: `/recipes/${r.id}/cover`, headers: h, payload: { photoId: b.photos[1].id } })).json();
    expect(cover.coverPhotoUrl).toBe(b.photos[1].url);
    const del = (await app.inject({ method: "DELETE", url: `/recipes/${r.id}/photos/${b.photos[1].id}`, headers: h })).json();
    expect(del.photos).toHaveLength(1);
    expect(del.coverPhotoUrl).toBe(del.photos[0].url);
  });
});

describe("URL safety", () => {
  it("classifies private addresses", () => {
    for (const ip of ["127.0.0.1", "10.0.0.5", "192.168.1.1", "172.16.0.1", "169.254.169.254", "0.0.0.0", "::1", "fd00::1", "::ffff:127.0.0.1", "fe80::1"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });
  it("refuses to fetch internal or non-http URLs", async () => {
    const r = (await app.inject({ method: "POST", url: "/recipes", headers: authz(token), payload: recipeBody })).json();
    for (const url of ["http://127.0.0.1:3000/health", "http://localhost/x.jpg", "http://169.254.169.254/latest/meta-data", "http://[::1]/x", "file:///etc/passwd", "ftp://example.com/a.jpg"]) {
      const res = await app.inject({ method: "POST", url: `/recipes/${r.id}/photos/from-url`, headers: authz(token), payload: { url } });
      expect(res.statusCode, url).toBeGreaterThanOrEqual(400);
      expect(res.statusCode, url).toBeLessThan(500);
    }
  });
});
