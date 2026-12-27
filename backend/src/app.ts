import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import fs from "node:fs";
import { z, ZodError } from "zod";
import {
  AiOutputError, AiUnavailableError, estimateCalories, generateRecipeFromImage, generateRecipeFromText, optimizeRecipe,
} from "./ai.js";
import { config } from "./config.js";
import { prisma } from "./db.js";
import { hashPassword, verifyPassword } from "./password.js";
import { registerPlanRoutes } from "./plans.js";
import { createAiRecipe, maybeAutoEstimateCalories, maybeAutoGeneratePicture } from "./recipeStore.js";
import { deletePhotoFile, ImageError, normalizeImage, photoUrl, storePhoto } from "./photos.js";
import { storageUsesS3 } from "./storage.js";
import { generateDishImage } from "./images.js";
import { fetchImage, FetchError } from "./safeFetch.js";
import {
  createRecipeSchema, credentialsSchema, optimizeRequestSchema, PLATFORM_FEE_FRACTION, PRICE_TIERS,
  priceTierSchema, recipeContentSchema, recipeUpdateSchema, registerSchema, type PriceTier, type RecipeContent,
} from "./schemas.js";
import { IapVerificationError, verifyAppleTransaction } from "./iap.js";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

const MAX_PHOTOS_PER_RECIPE = 20;
const AI_LIMIT = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };
const AUTH_LIMIT = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };

type RecipeWithPhotos = Awaited<ReturnType<typeof loadRecipe>>;
async function loadRecipe(id: string, userId: string) {
  return prisma.recipe.findFirst({
    where: { id, userId },
    include: { photos: { orderBy: { createdAt: "asc" } } },
  });
}

/** Read-only lookup for viewing a recipe: the owner can view it regardless of
 * visibility, anyone else only if it is public. Never use this for mutations. */
async function loadViewableRecipe(id: string, userId: string) {
  return prisma.recipe.findFirst({
    where: { id, OR: [{ userId }, { visibility: "public" }] },
    include: { photos: { orderBy: { createdAt: "asc" } }, user: { select: { displayName: true } } },
  });
}

async function hasPurchased(recipeId: string, buyerId: string): Promise<boolean> {
  return (await prisma.purchase.findUnique({ where: { buyerId_recipeId: { buyerId, recipeId } } })) != null;
}

function priceInfo(priceTier: string) {
  const tier = (priceTier in PRICE_TIERS ? priceTier : "free") as PriceTier;
  return { priceTier: tier, priceCents: PRICE_TIERS[tier].cents };
}

/**
 * Serializes a recipe for its viewer. `unlocked` controls whether the full ingredients
 * and steps are included: always true for the owner and for free recipes, otherwise
 * only once a Purchase record exists for this viewer. Locked paid recipes still show
 * everything else (title, photo, description, price) so buyers can decide before paying.
 */
function serialize(
  r: NonNullable<RecipeWithPhotos> & { user?: { displayName: string } },
  viewerId?: string,
  unlocked = true,
) {
  const isOwner = viewerId === undefined || viewerId === r.userId;
  const photos = (isOwner ? r.photos : r.photos.filter((p) => p.source !== "url"))
    .map((p) => ({ id: p.id, url: photoUrl(p.filename), source: p.source }));
  const cover = photos.find((p) => p.id === r.coverPhotoId) ?? photos[0] ?? null;
  const { originalData, notes, user, ingredients, steps, ...rest } = r;
  const canSeeFull = isOwner || unlocked;
  return {
    ...rest,
    ...priceInfo(r.priceTier),
    notes: isOwner ? notes : "",
    ingredients: canSeeFull ? ingredients : [],
    steps: canSeeFull ? steps : [],
    locked: !canSeeFull,
    photos,
    coverPhotoUrl: cover?.url ?? null,
    canRevert: isOwner && originalData != null,
    isOwner,
    // Only present (and only needed) when viewing someone else's public recipe.
    author: isOwner ? undefined : (user ? { id: r.userId, displayName: user.displayName } : undefined),
  };
}

type FeedRecipe = NonNullable<RecipeWithPhotos> & { user: { displayName: string } };

/**
 * Serializes a public recipe for the cross-user Home feed. Unlike serialize(), this
 * never exposes the owner's private notes, email, "url"-sourced photos (saved from
 * the web, schema-documented as private-only even when the recipe itself is public),
 * or the ingredients/steps of a paid recipe the viewer hasn't bought.
 */
function serializeFeedItem(r: FeedRecipe) {
  const photos = r.photos.filter((p) => p.source !== "url").map((p) => ({ id: p.id, url: photoUrl(p.filename), source: p.source }));
  const cover = photos.find((p) => p.id === r.coverPhotoId) ?? photos[0] ?? null;
  return {
    id: r.id, title: r.title, description: r.description, cuisine: r.cuisine,
    servings: r.servings, timeMinutes: r.timeMinutes, tags: r.tags,
    caloriesTotal: r.caloriesTotal, caloriesPerServing: r.caloriesPerServing,
    ...priceInfo(r.priceTier),
    photos, coverPhotoUrl: cover?.url ?? null,
    author: { id: r.userId, displayName: r.user.displayName },
    updatedAt: r.updatedAt,
  };
}

const idParams = z.object({ id: z.string().min(1) });

export async function buildApp(opts: { logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 1024 * 1024 });

  await app.register(cors, { origin: true });
  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
  await app.register(jwt, { secret: config.jwtSecret, sign: { expiresIn: "30d" } });
  await app.register(multipart, { limits: { fileSize: config.maxImageBytes, files: 1 } });
  if (!storageUsesS3) {
    // Local dev: serve uploaded photos directly from disk. In production, photos
    // live in an S3-compatible bucket and are served from its own public URL.
    fs.mkdirSync(config.uploadDir, { recursive: true });
    await app.register(fastifyStatic, {
      root: config.uploadDir,
      prefix: "/photos/",
      maxAge: "30d",
      immutable: true,
    });
  }

  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: "Invalid input", details: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
    }
    if (err instanceof FetchError) return reply.code(err.status).send({ error: err.message });
    if (err instanceof ImageError) return reply.code(400).send({ error: err.message });
    if (err instanceof AiUnavailableError) return reply.code(503).send({ error: err.message });
    if (err instanceof AiOutputError) return reply.code(502).send({ error: err.message });
    if (err.code === "FST_REQ_FILE_TOO_LARGE") return reply.code(413).send({ error: "Image is too large" });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.code(500).send({ error: "Internal server error" });
  });

  const auth = async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      return reply.code(401).send({ error: "Unauthorized" });
    }
  };
  const uid = (req: FastifyRequest) => req.user.sub;

  async function readUpload(req: FastifyRequest): Promise<Buffer> {
    const file = await req.file();
    if (!file) throw new ImageError("No image was uploaded");
    const buf = await file.toBuffer();
    if (file.file.truncated) throw new FetchError("Image is too large", 413);
    return buf;
  }

  app.get("/health", async () => ({ ok: true }));

  // ---------- auth ----------
  app.post("/auth/register", AUTH_LIMIT, async (req, reply) => {
    const body = registerSchema.parse(req.body);
    if (await prisma.user.findUnique({ where: { email: body.email } })) {
      return reply.code(409).send({ error: "Email is already registered" });
    }
    const user = await prisma.user.create({
      data: { email: body.email, displayName: body.displayName, passwordHash: await hashPassword(body.password) },
    });
    return reply.code(201).send({
      token: app.jwt.sign({ sub: user.id }),
      user: { id: user.id, email: user.email, displayName: user.displayName },
    });
  });

  app.post("/auth/login", AUTH_LIMIT, async (req, reply) => {
    const body = credentialsSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    // same response for unknown email and wrong password
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      return reply.code(401).send({ error: "Invalid email or password" });
    }
    return { token: app.jwt.sign({ sub: user.id }), user: { id: user.id, email: user.email, displayName: user.displayName } };
  });

  app.get("/me", { preHandler: auth }, async (req, reply) => {
    const user = await prisma.user.findUnique({ where: { id: uid(req) } });
    if (!user) return reply.code(401).send({ error: "Unauthorized" });
    return { id: user.id, email: user.email, displayName: user.displayName };
  });

  // ---------- AI generation (returns a draft; nothing is saved as a recipe yet) ----------
  app.post("/recipes/generate", { preHandler: auth, ...AI_LIMIT }, async (req) => {
    const buf = await readUpload(req);
    const photo = await storePhoto({ userId: uid(req), data: buf, source: "upload" });
    const jpeg = await normalizeImage(buf);
    const draft = await generateRecipeFromImage(jpeg);
    return { draft, photo: { id: photo.id, url: photoUrl(photo.filename), source: photo.source } };
  });

  app.post("/recipes/generate-from-url", { preHandler: auth, ...AI_LIMIT }, async (req) => {
    const { url } = z.object({ url: z.string().url().max(2000) }).parse(req.body);
    const buf = await fetchImage(url, { maxBytes: config.maxImageBytes });
    const photo = await storePhoto({ userId: uid(req), data: buf, source: "url", sourceUrl: url });
    const jpeg = await normalizeImage(buf);
    const draft = await generateRecipeFromImage(jpeg);
    return { draft, photo: { id: photo.id, url: photoUrl(photo.filename), source: photo.source } };
  });

  // Write a basic recipe from a dish name/description and save it to the book.
  app.post("/recipes/generate-from-text", { preHandler: auth, ...AI_LIMIT }, async (req, reply) => {
    const body = z.object({
      title: z.string().trim().min(1).max(120),
      description: z.string().trim().max(1000).optional(),
      servings: z.number().int().min(1).max(100).optional(),
    }).strict().parse(req.body);
    const content = await generateRecipeFromText(body);
    const recipe = await prisma.$transaction((tx) => createAiRecipe(tx, uid(req), content));
    await maybeAutoGeneratePicture(prisma, uid(req), recipe);
    await maybeAutoEstimateCalories(prisma, uid(req), recipe);
    return reply.code(201).send(serialize((await loadRecipe(recipe.id, uid(req)))!));
  });

  // ---------- recipe book ----------
  app.post("/recipes", { preHandler: auth }, async (req, reply) => {
    const { photoIds, isAiGenerated, notes, visibility, priceTier, ...content } = createRecipeSchema.parse(req.body);
    const userId = uid(req);
    const photos = photoIds.length
      ? await prisma.photo.findMany({ where: { id: { in: photoIds }, userId, recipeId: null } })
      : [];
    if (photos.length !== new Set(photoIds).size) {
      return reply.code(400).send({ error: "One or more photos are invalid or already used" });
    }
    const recipe = await prisma.$transaction(async (tx) => {
      const created = await tx.recipe.create({
        data: {
          userId, notes, visibility, priceTier,
          title: content.title, description: content.description, cuisine: content.cuisine,
          servings: content.servings, timeMinutes: content.timeMinutes,
          ingredients: content.ingredients, steps: content.steps, tags: content.tags,
          originalData: isAiGenerated ? (content as object) : undefined,
          coverPhotoId: photoIds[0] ?? null,
        },
      });
      if (photoIds.length) {
        await tx.photo.updateMany({ where: { id: { in: photoIds } }, data: { recipeId: created.id } });
      }
      return created;
    });
    if (photoIds.length === 0) await maybeAutoGeneratePicture(prisma, userId, recipe);
    await maybeAutoEstimateCalories(prisma, userId, recipe);
    return reply.code(201).send(serialize((await loadRecipe(recipe.id, userId))!));
  });

  app.get("/recipes", { preHandler: auth }, async (req) => {
    const q = z.object({
      q: z.string().trim().max(100).optional(),
      tag: z.string().trim().max(40).optional(),
      favorite: z.enum(["true", "false"]).optional(),
    }).parse(req.query);
    const rows = await prisma.recipe.findMany({
      where: { userId: uid(req), ...(q.favorite === "true" ? { favorite: true } : {}) },
      include: { photos: { orderBy: { createdAt: "asc" } } },
      orderBy: { updatedAt: "desc" },
      take: 500,
    });
    const needle = q.q?.toLowerCase();
    const tag = q.tag?.toLowerCase();
    return rows
      .filter((r) => {
        const tags = (r.tags as string[]).map((t) => t.toLowerCase());
        if (tag && !tags.includes(tag)) return false;
        if (!needle) return true;
        const hay = [r.title, r.description, r.cuisine, r.notes, ...tags,
          ...(r.ingredients as { name: string }[]).map((i) => i.name)].join("\n").toLowerCase();
        return hay.includes(needle);
      })
      .map((r) => serialize(r));
  });

  // ---------- home feed (public recipes from all users, or just followed users) ----------
  app.get("/feed", { preHandler: auth }, async (req) => {
    const { scope } = z.object({ scope: z.enum(["explore", "following"]).default("explore") }).parse(req.query);
    const where =
      scope === "following"
        ? { visibility: "public", userId: { in: (await prisma.follow.findMany({
            where: { followerId: uid(req) }, select: { followeeId: true },
          })).map((f) => f.followeeId) } }
        : { visibility: "public" as const };
    const rows = await prisma.recipe.findMany({
      where,
      include: { photos: { orderBy: { createdAt: "asc" } }, user: { select: { displayName: true } } },
      // Placeholder ranking: most recently updated first. A real ranking
      // algorithm can replace this ordering (and this query) later.
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
    return rows.map(serializeFeedItem);
  });

  // ---------- user profiles & follows ----------
  app.get("/users/:id", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const viewerId = uid(req);
    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, displayName: true } });
    if (!user) return reply.code(404).send({ error: "User not found" });
    const [followerCount, followingCount, isFollowing, recipes] = await Promise.all([
      prisma.follow.count({ where: { followeeId: id } }),
      prisma.follow.count({ where: { followerId: id } }),
      id === viewerId ? false : prisma.follow.findUnique({ where: { followerId_followeeId: { followerId: viewerId, followeeId: id } } }).then(Boolean),
      prisma.recipe.findMany({
        where: { userId: id, visibility: "public" },
        include: { photos: { orderBy: { createdAt: "asc" } }, user: { select: { displayName: true } } },
        orderBy: { updatedAt: "desc" },
        take: 100,
      }),
    ]);
    return {
      id: user.id, displayName: user.displayName,
      followerCount, followingCount, isFollowing, isSelf: id === viewerId,
      recipes: recipes.map(serializeFeedItem),
    };
  });

  app.post("/users/:id/follow", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const followerId = uid(req);
    if (id === followerId) return reply.code(400).send({ error: "You can't follow yourself" });
    if (!(await prisma.user.findUnique({ where: { id }, select: { id: true } }))) {
      return reply.code(404).send({ error: "User not found" });
    }
    await prisma.follow.upsert({
      where: { followerId_followeeId: { followerId, followeeId: id } },
      create: { followerId, followeeId: id },
      update: {},
    });
    return reply.code(204).send();
  });

  app.delete("/users/:id/follow", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    await prisma.follow.deleteMany({ where: { followerId: uid(req), followeeId: id } });
    return reply.code(204).send();
  });

  app.get("/recipes/:id", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const userId = uid(req);
    const r = await loadViewableRecipe(id, userId);
    if (!r) return reply.code(404).send({ error: "Recipe not found" });
    const unlocked = r.userId === userId || r.priceTier === "free" || (await hasPurchased(id, userId));
    return serialize(r, userId, unlocked);
  });

  // ---------- paid recipes ----------
  // Step 1: get a one-time token to bind the StoreKit purchase to this (buyer, recipe).
  app.post("/recipes/:id/purchase-intent", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const buyerId = uid(req);
    const r = await loadViewableRecipe(id, buyerId);
    if (!r) return reply.code(404).send({ error: "Recipe not found" });
    if (r.userId === buyerId) return reply.code(400).send({ error: "You can't buy your own recipe" });
    if (r.priceTier === "free") return reply.code(400).send({ error: "This recipe isn't for sale" });
    if (await hasPurchased(id, buyerId)) return reply.code(409).send({ error: "You already own this recipe" });
    const intent = await prisma.purchaseIntent.create({
      data: { buyerId, recipeId: id, priceTier: r.priceTier },
    });
    const tier = priceTierSchema.parse(r.priceTier);
    return reply.code(201).send({
      intentId: intent.id, appleProductId: PRICE_TIERS[tier].appleProductId, priceCents: PRICE_TIERS[tier].cents,
    });
  });

  // Step 2: after StoreKit completes the purchase, verify Apple's signed transaction
  // and record the sale. Idempotent: replaying the same transaction is a no-op.
  app.post("/recipes/:id/purchase", { preHandler: auth, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const buyerId = uid(req);
    const { intentId, signedTransactionInfo } = z.object({
      intentId: z.string().min(1), signedTransactionInfo: z.string().min(1),
    }).parse(req.body);

    const r = await loadViewableRecipe(id, buyerId);
    if (!r) return reply.code(404).send({ error: "Recipe not found" });

    const intent = await prisma.purchaseIntent.findUnique({ where: { id: intentId } });
    if (!intent || intent.buyerId !== buyerId || intent.recipeId !== id || intent.consumed) {
      return reply.code(400).send({ error: "This purchase session is invalid or already used" });
    }

    let tx;
    try {
      tx = await verifyAppleTransaction(signedTransactionInfo);
    } catch (e) {
      if (e instanceof IapVerificationError) return reply.code(402).send({ error: e.message });
      throw e;
    }
    if (tx.revoked) return reply.code(402).send({ error: "This purchase was refunded or revoked" });
    if (tx.appAccountToken !== intentId) {
      return reply.code(402).send({ error: "The purchase does not match this recipe" });
    }
    const expectedProductId = PRICE_TIERS[priceTierSchema.parse(intent.priceTier)].appleProductId;
    if (tx.productId !== expectedProductId) {
      return reply.code(402).send({ error: "The purchase does not match this recipe's price" });
    }

    const platformFeeCents = Math.round(tx.priceCents * PLATFORM_FEE_FRACTION);
    try {
      await prisma.$transaction(async (dbtx) => {
        await dbtx.purchaseIntent.update({ where: { id: intentId }, data: { consumed: true } });
        await dbtx.purchase.create({
          data: {
            buyerId, sellerId: r.userId, recipeId: id,
            priceTier: intent.priceTier, priceCents: tx.priceCents,
            platformFeeCents, sellerOwedCents: tx.priceCents - platformFeeCents,
            appleTransactionId: tx.originalTransactionId,
          },
        });
      });
    } catch (e: any) {
      // Unique constraint hit: either this exact Apple transaction, or this
      // (buyer, recipe) pair, was already recorded. Treat as success (idempotent).
      if (e?.code !== "P2002") throw e;
    }

    const updated = await loadViewableRecipe(id, buyerId);
    return reply.code(201).send(serialize(updated!, buyerId, true));
  });

  app.patch("/recipes/:id", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const body = recipeUpdateSchema.parse(req.body);
    const existing = await loadRecipe(id, uid(req));
    if (!existing) return reply.code(404).send({ error: "Recipe not found" });
    if (body.priceTier !== undefined && body.priceTier !== existing.priceTier) {
      if (await prisma.purchase.count({ where: { recipeId: id } })) {
        return reply.code(409).send({ error: "This recipe's price can't be changed after it has been purchased" });
      }
    }
    await prisma.recipe.update({ where: { id }, data: body });
    return serialize((await loadRecipe(id, uid(req)))!);
  });

  app.delete("/recipes/:id", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const r = await loadRecipe(id, uid(req));
    if (!r) return reply.code(404).send({ error: "Recipe not found" });
    await prisma.recipe.delete({ where: { id } });
    await Promise.all(r.photos.map((p) => deletePhotoFile(p.filename)));
    return reply.code(204).send();
  });

  app.post("/recipes/:id/revert", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const r = await loadRecipe(id, uid(req));
    if (!r) return reply.code(404).send({ error: "Recipe not found" });
    if (!r.originalData) return reply.code(409).send({ error: "No original version to revert to" });
    const orig = recipeContentSchema.parse(r.originalData);
    await prisma.recipe.update({ where: { id }, data: orig });
    return serialize((await loadRecipe(id, uid(req)))!);
  });

  // Returns a proposal. The client shows a diff and saves it with PATCH if accepted.
  app.post("/recipes/:id/optimize", { preHandler: auth, ...AI_LIMIT }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const body = optimizeRequestSchema.parse(req.body);
    const r = await loadRecipe(id, uid(req));
    if (!r) return reply.code(404).send({ error: "Recipe not found" });
    const current: RecipeContent = recipeContentSchema.parse(r);
    return optimizeRecipe(current, body);
  });

  // ---------- photos ----------
  async function attach(req: FastifyRequest, reply: FastifyReply, data: Buffer, source: "upload" | "url", sourceUrl?: string) {
    const { id } = idParams.parse(req.params);
    const r = await loadRecipe(id, uid(req));
    if (!r) return reply.code(404).send({ error: "Recipe not found" });
    if (r.photos.length >= MAX_PHOTOS_PER_RECIPE) {
      return reply.code(409).send({ error: `A recipe can have at most ${MAX_PHOTOS_PER_RECIPE} photos` });
    }
    const photo = await storePhoto({ userId: uid(req), recipeId: id, data, source, sourceUrl });
    if (!r.coverPhotoId) await prisma.recipe.update({ where: { id }, data: { coverPhotoId: photo.id } });
    return reply.code(201).send(serialize((await loadRecipe(id, uid(req)))!));
  }

  app.post("/recipes/:id/photos", { preHandler: auth }, async (req, reply) => {
    return attach(req, reply, await readUpload(req), "upload");
  });

  app.post("/recipes/:id/photos/from-url", { preHandler: auth, ...AI_LIMIT }, async (req, reply) => {
    const { url } = z.object({ url: z.string().url().max(2000) }).parse(req.body);
    const buf = await fetchImage(url, { maxBytes: config.maxImageBytes });
    return attach(req, reply, buf, "url", url);
  });

  // Generate an AI picture for a recipe that has no photos yet.
  const generatingPictures = new Set<string>();
  app.post("/recipes/:id/photos/generate", {
    preHandler: auth,
    config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
  }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const r = await loadRecipe(id, uid(req));
    if (!r) return reply.code(404).send({ error: "Recipe not found" });
    if (r.photos.length > 0) return reply.code(409).send({ error: "This recipe already has a picture" });
    if (generatingPictures.has(id)) return reply.code(409).send({ error: "A picture is already being generated" });
    generatingPictures.add(id);
    try {
      const image = await generateDishImage(
        { title: r.title, description: r.description, cuisine: r.cuisine, ingredients: r.ingredients as { name: string }[] },
        uid(req),
      );
      const photo = await storePhoto({ userId: uid(req), recipeId: id, data: image, source: "ai" });
      await prisma.recipe.update({ where: { id }, data: { coverPhotoId: photo.id } });
    } finally {
      generatingPictures.delete(id);
    }
    return reply.code(201).send(serialize((await loadRecipe(id, uid(req)))!));
  });

  // Estimate (or re-estimate) calories for a recipe. Unlike pictures, this can be
  // called again later (e.g. after editing ingredients) since it's just a text call.
  const estimatingCalories = new Set<string>();
  app.post("/recipes/:id/calories", {
    preHandler: auth,
    config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
  }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const r = await loadRecipe(id, uid(req));
    if (!r) return reply.code(404).send({ error: "Recipe not found" });
    if (estimatingCalories.has(id)) return reply.code(409).send({ error: "Calories are already being estimated" });
    estimatingCalories.add(id);
    try {
      const { caloriesTotal, caloriesPerServing } = await estimateCalories({
        title: r.title, servings: r.servings, ingredients: r.ingredients,
      });
      await prisma.recipe.update({ where: { id }, data: { caloriesTotal, caloriesPerServing } });
    } finally {
      estimatingCalories.delete(id);
    }
    return reply.code(201).send(serialize((await loadRecipe(id, uid(req)))!));
  });

  app.put("/recipes/:id/cover", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const { photoId } = z.object({ photoId: z.string() }).parse(req.body);
    const r = await loadRecipe(id, uid(req));
    if (!r) return reply.code(404).send({ error: "Recipe not found" });
    if (!r.photos.some((p) => p.id === photoId)) return reply.code(400).send({ error: "Photo does not belong to this recipe" });
    await prisma.recipe.update({ where: { id }, data: { coverPhotoId: photoId } });
    return serialize((await loadRecipe(id, uid(req)))!);
  });

  app.delete("/recipes/:id/photos/:photoId", { preHandler: auth }, async (req, reply) => {
    const { id, photoId } = z.object({ id: z.string(), photoId: z.string() }).parse(req.params);
    const r = await loadRecipe(id, uid(req));
    const photo = r?.photos.find((p) => p.id === photoId);
    if (!r || !photo) return reply.code(404).send({ error: "Photo not found" });
    await prisma.photo.delete({ where: { id: photoId } });
    if (r.coverPhotoId === photoId) await prisma.recipe.update({ where: { id }, data: { coverPhotoId: null } });
    await deletePhotoFile(photo.filename);
    return serialize((await loadRecipe(id, uid(req)))!);
  });

  // Recipes the user has purchased (the "Paid" tab).
  app.get("/purchases", { preHandler: auth }, async (req) => {
    const purchases = await prisma.purchase.findMany({
      where: { buyerId: uid(req) },
      orderBy: { createdAt: "desc" },
      include: {
        recipe: { include: { photos: { orderBy: { createdAt: "asc" } }, user: { select: { displayName: true } } } },
      },
    });
    return purchases
      .filter((p) => p.recipe != null)
      .map((p) => ({ ...serializeFeedItem(p.recipe as FeedRecipe), purchasedAt: p.createdAt }));
  });

  registerPlanRoutes(app, auth);

  return app;
}
