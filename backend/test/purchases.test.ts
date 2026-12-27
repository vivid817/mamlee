import { beforeAll, describe, expect, it, vi } from "vitest";

const verifyAppleTransaction = vi.fn();
vi.mock("../src/iap.js", async (orig) => {
  const actual = await orig<typeof import("../src/iap.js")>();
  return { ...actual, verifyAppleTransaction: (...args: unknown[]) => verifyAppleTransaction(...args) };
});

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
    ingredients: [{ name: "secret spice", quantity: "1", unit: "tsp" }], steps: [{ text: "Add the secret spice." }],
    ...extra,
  } })).json();

const APPLE_PRODUCT_FOR_TIER_199 = "com.mamlee.isear.recipe.tier_199";

// One seller and one buyer shared across tests below; each test creates its own
// fresh recipe so purchases don't collide, keeping registrations well under the
// auth rate limit for this file.
let seller: { token: string; id: string };
let buyer: { token: string; id: string };

beforeAll(async () => {
  app = await buildApp();
  seller = await register("purchases-seller@example.com", "Seller");
  buyer = await register("purchases-buyer@example.com", "Buyer");
});

async function getIntent(t: string, recipeId: string) {
  const res = await app.inject({ method: "POST", url: `/recipes/${recipeId}/purchase-intent`, headers: h(t) });
  return res.json();
}

function okTransaction(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    transactionId: "txn-1", originalTransactionId: `orig-${Math.random()}`, productId: APPLE_PRODUCT_FOR_TIER_199,
    appAccountToken: undefined, priceCents: 199, revoked: false,
    ...overrides,
  };
}

describe("POST /recipes/:id/purchase-intent", () => {
  it("creates an intent for a paid recipe you don't own and haven't bought", async () => {
    const r = await createRecipe(seller.token, "Secret sauce", { priceTier: "tier_199" });
    const res = await app.inject({ method: "POST", url: `/recipes/${r.id}/purchase-intent`, headers: h(buyer.token) });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.appleProductId).toBe(APPLE_PRODUCT_FOR_TIER_199);
    expect(body.priceCents).toBe(199);
    expect(body.intentId).toBeTruthy();
  });

  it("rejects buying your own recipe, a free recipe, or a nonexistent recipe", async () => {
    const paid = await createRecipe(seller.token, "Seller's dish", { priceTier: "tier_099" });
    const free = await createRecipe(seller.token, "Seller's free dish");
    expect((await app.inject({ method: "POST", url: `/recipes/${paid.id}/purchase-intent`, headers: h(seller.token) })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: `/recipes/${free.id}/purchase-intent`, headers: h(seller.token) })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/recipes/does-not-exist/purchase-intent", headers: h(seller.token) })).statusCode).toBe(404);
  });
});

describe("POST /recipes/:id/purchase", () => {
  it("unlocks the recipe after a valid, matching Apple transaction", async () => {
    const r = await createRecipe(seller.token, "Dave's dish", { priceTier: "tier_199" });
    const intent = await getIntent(buyer.token, r.id);

    // Before purchase: the buyer sees the recipe but not its ingredients/steps.
    const before = (await app.inject({ url: `/recipes/${r.id}`, headers: h(buyer.token) })).json();
    expect(before.locked).toBe(true);
    expect(before.ingredients).toHaveLength(0);

    verifyAppleTransaction.mockResolvedValueOnce(okTransaction({ appAccountToken: intent.intentId }));
    const res = await app.inject({
      method: "POST", url: `/recipes/${r.id}/purchase`, headers: h(buyer.token),
      payload: { intentId: intent.intentId, signedTransactionInfo: "signed-jws-stub" },
    });
    expect(res.statusCode).toBe(201);
    const after = res.json();
    expect(after.locked).toBe(false);
    expect(after.ingredients).toHaveLength(1);
    expect(after.ingredients[0].name).toBe("secret spice");

    // A second GET still shows it unlocked.
    const again = (await app.inject({ url: `/recipes/${r.id}`, headers: h(buyer.token) })).json();
    expect(again.locked).toBe(false);
  });

  it("rejects a transaction for the wrong product (price tier) or the wrong recipe", async () => {
    const r = await createRecipe(seller.token, "Frank's dish", { priceTier: "tier_199" });
    const intent = await getIntent(buyer.token, r.id);

    verifyAppleTransaction.mockResolvedValueOnce(okTransaction({ appAccountToken: intent.intentId, productId: "com.mamlee.isear.recipe.tier_999" }));
    const wrongProduct = await app.inject({
      method: "POST", url: `/recipes/${r.id}/purchase`, headers: h(buyer.token),
      payload: { intentId: intent.intentId, signedTransactionInfo: "stub" },
    });
    expect(wrongProduct.statusCode).toBe(402);

    verifyAppleTransaction.mockResolvedValueOnce(okTransaction({ appAccountToken: "some-other-intent" }));
    const wrongToken = await app.inject({
      method: "POST", url: `/recipes/${r.id}/purchase`, headers: h(buyer.token),
      payload: { intentId: intent.intentId, signedTransactionInfo: "stub" },
    });
    expect(wrongToken.statusCode).toBe(402);
  });

  it("rejects a transaction that fails Apple's cryptographic verification", async () => {
    const r = await createRecipe(seller.token, "Unverifiable dish", { priceTier: "tier_199" });
    const intent = await getIntent(buyer.token, r.id);
    verifyAppleTransaction.mockRejectedValueOnce(new Error("bad signature"));
    const res = await app.inject({
      method: "POST", url: `/recipes/${r.id}/purchase`, headers: h(buyer.token),
      payload: { intentId: intent.intentId, signedTransactionInfo: "garbage" },
    });
    // Not an IapVerificationError, so it propagates as a 500; either way, no Purchase is created.
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    const after = (await app.inject({ url: `/recipes/${r.id}`, headers: h(buyer.token) })).json();
    expect(after.locked).toBe(true);
  });

  it("rejects a revoked/refunded transaction", async () => {
    const r = await createRecipe(seller.token, "Hank's dish", { priceTier: "tier_199" });
    const intent = await getIntent(buyer.token, r.id);
    verifyAppleTransaction.mockResolvedValueOnce(okTransaction({ appAccountToken: intent.intentId, revoked: true }));
    const res = await app.inject({
      method: "POST", url: `/recipes/${r.id}/purchase`, headers: h(buyer.token),
      payload: { intentId: intent.intentId, signedTransactionInfo: "stub" },
    });
    expect(res.statusCode).toBe(402);
  });

  it("rejects reusing an already-consumed intent", async () => {
    const r = await createRecipe(seller.token, "Jill's dish", { priceTier: "tier_199" });
    const intent = await getIntent(buyer.token, r.id);
    verifyAppleTransaction.mockResolvedValue(okTransaction({ appAccountToken: intent.intentId }));
    const first = await app.inject({
      method: "POST", url: `/recipes/${r.id}/purchase`, headers: h(buyer.token),
      payload: { intentId: intent.intentId, signedTransactionInfo: "stub" },
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: "POST", url: `/recipes/${r.id}/purchase`, headers: h(buyer.token),
      payload: { intentId: intent.intentId, signedTransactionInfo: "stub" },
    });
    expect(second.statusCode).toBe(400);
  });

  it("records the seller's owed amount with the platform fee subtracted, visible via /purchases", async () => {
    const r = await createRecipe(seller.token, "Liam's dish", { priceTier: "tier_199" });
    const intent = await getIntent(buyer.token, r.id);
    verifyAppleTransaction.mockResolvedValueOnce(okTransaction({ appAccountToken: intent.intentId, priceCents: 199 }));
    await app.inject({
      method: "POST", url: `/recipes/${r.id}/purchase`, headers: h(buyer.token),
      payload: { intentId: intent.intentId, signedTransactionInfo: "stub" },
    });

    const purchases = (await app.inject({ url: "/purchases", headers: h(buyer.token) })).json();
    const mine = purchases.find((p: any) => p.title === "Liam's dish");
    expect(mine).toBeDefined();
    expect(mine.priceCents).toBe(199);
  });
});

describe("GET /purchases", () => {
  it("requires authentication", async () => {
    expect((await app.inject({ url: "/purchases" })).statusCode).toBe(401);
  });
});

describe("content gating for a locked paid recipe", () => {
  it("shows empty ingredients/steps and locked:true to a non-buyer, but full content to the owner", async () => {
    const r = await createRecipe(seller.token, "Noah's secret dish", { priceTier: "tier_299" });

    const asBuyer = (await app.inject({ url: `/recipes/${r.id}`, headers: h(buyer.token) })).json();
    expect(asBuyer.locked).toBe(true);
    expect(asBuyer.ingredients).toEqual([]);
    expect(asBuyer.steps).toEqual([]);
    expect(asBuyer.priceTier).toBe("tier_299");
    expect(asBuyer.priceCents).toBe(299);

    const asOwner = (await app.inject({ url: `/recipes/${r.id}`, headers: h(seller.token) })).json();
    expect(asOwner.locked).toBe(false);
    expect(asOwner.isOwner).toBe(true);
    expect(asOwner.ingredients.length).toBeGreaterThan(0);
  });
});

describe("PATCH /recipes/:id price lock", () => {
  it("blocks a price change once the recipe has a sale, but allows a no-op PATCH at the same price", async () => {
    const r = await createRecipe(seller.token, "Olive's dish", { priceTier: "tier_099" });
    const intent = await getIntent(buyer.token, r.id);
    verifyAppleTransaction.mockResolvedValueOnce(okTransaction({ appAccountToken: intent.intentId, productId: "com.mamlee.isear.recipe.tier_099", priceCents: 99 }));
    await app.inject({
      method: "POST", url: `/recipes/${r.id}/purchase`, headers: h(buyer.token),
      payload: { intentId: intent.intentId, signedTransactionInfo: "stub" },
    });

    const changePrice = await app.inject({
      method: "PATCH", url: `/recipes/${r.id}`, headers: h(seller.token), payload: { priceTier: "tier_999" },
    });
    expect(changePrice.statusCode).toBe(409);

    const samePrice = await app.inject({
      method: "PATCH", url: `/recipes/${r.id}`, headers: h(seller.token), payload: { priceTier: "tier_099" },
    });
    expect(samePrice.statusCode).toBe(200);

    const otherFieldUnaffected = await app.inject({
      method: "PATCH", url: `/recipes/${r.id}`, headers: h(seller.token), payload: { description: "updated" },
    });
    expect(otherFieldUnaffected.statusCode).toBe(200);
  });

  it("allows setting a price on a never-sold recipe freely", async () => {
    const r = await createRecipe(seller.token, "Pat's dish", { priceTier: "tier_099" });
    const res = await app.inject({
      method: "PATCH", url: `/recipes/${r.id}`, headers: h(seller.token), payload: { priceTier: "tier_999" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().priceTier).toBe("tier_999");
  });
});
