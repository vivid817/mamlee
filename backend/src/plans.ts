import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { generateRecipeFromText } from "./ai.js";
import { prisma } from "./db.js";
import { mergeIngredients } from "./ingredients.js";
import { photoUrl } from "./photos.js";
import { createAiRecipe, maybeAutoEstimateCalories, maybeAutoGeneratePicture } from "./recipeStore.js";
import { ingredientSchema } from "./schemas.js";

export const COURSES = ["starter", "main", "side", "dessert", "drink", "other"] as const;
const MAX_ITEMS_PER_PLAN = 100;

// A real calendar date in YYYY-MM-DD form (rejects 2026-02-30).
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "date is not a real calendar date");

const planCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  date: dateSchema.nullable().optional(),
  notes: z.string().max(10_000).optional(),
}).strict();
const planUpdateSchema = planCreateSchema.partial().strict();
const itemCreateSchema = z.object({ recipeId: z.string().min(1), course: z.enum(COURSES).default("main") }).strict();
const generateItemSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).optional(),
  course: z.enum(COURSES).default("main"),
  servings: z.number().int().min(1).max(100).optional(),
}).strict();
const itemUpdateSchema = z.object({ course: z.enum(COURSES) }).strict();
const haveSchema = z.object({ key: z.string().min(1).max(200), have: z.boolean() }).strict();
const idParams = z.object({ id: z.string().min(1) });
const itemParams = z.object({ id: z.string().min(1), itemId: z.string().min(1) });

const planInclude = {
  items: {
    orderBy: { createdAt: "asc" as const },
    include: { recipe: { include: { photos: { orderBy: { createdAt: "asc" as const } } } } },
  },
};
type PlanFull = NonNullable<Awaited<ReturnType<typeof loadPlan>>>;

function loadPlan(id: string, userId: string) {
  return prisma.plan.findFirst({ where: { id, userId }, include: planInclude });
}

function coverOf(r: PlanFull["items"][number]["recipe"]) {
  const p = r.photos.find((x) => x.id === r.coverPhotoId) ?? r.photos[0];
  return p ? photoUrl(p.filename) : null;
}

function serialize(p: PlanFull) {
  return {
    id: p.id, name: p.name, date: p.date, notes: p.notes, createdAt: p.createdAt, updatedAt: p.updatedAt,
    items: p.items.map((i) => ({
      id: i.id, course: i.course,
      recipe: {
        id: i.recipe.id, title: i.recipe.title, servings: i.recipe.servings,
        timeMinutes: i.recipe.timeMinutes, coverPhotoUrl: coverOf(i.recipe),
      },
    })),
  };
}

const ingredientList = z.array(ingredientSchema);

/** Every ingredient in the plan's recipes, merged, with whether the user already has it. */
async function planIngredients(plan: PlanFull) {
  const sources = plan.items.map((i) => {
    const parsed = ingredientList.safeParse(i.recipe.ingredients);
    return { recipeTitle: i.recipe.title, ingredients: parsed.success ? parsed.data : [] };
  });
  const have = new Set((await prisma.planIngredientHave.findMany({ where: { planId: plan.id } })).map((h) => h.key));
  return mergeIngredients(sources).map((m) => ({ ...m, have: have.has(m.key) }));
}

export function registerPlanRoutes(
  app: FastifyInstance,
  auth: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>,
) {
  const uid = (req: FastifyRequest) => req.user.sub;

  // Upcoming dated plans first (soonest first), then undated, then past (most recent first).
  app.get("/plans", { preHandler: auth }, async (req) => {
    const rows = await prisma.plan.findMany({ where: { userId: uid(req) }, include: planInclude, take: 500 });
    const today = new Date().toISOString().slice(0, 10);
    const rank = (p: PlanFull) => (p.date == null ? 1 : p.date >= today ? 0 : 2);
    rows.sort((a, b) => {
      const ra = rank(a), rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (ra === 0) return a.date!.localeCompare(b.date!);
      if (ra === 2) return b.date!.localeCompare(a.date!);
      return b.updatedAt.getTime() - a.updatedAt.getTime();
    });
    return rows.map(serialize);
  });

  app.post("/plans", { preHandler: auth }, async (req, reply) => {
    const body = planCreateSchema.parse(req.body);
    const plan = await prisma.plan.create({
      data: { userId: uid(req), name: body.name, date: body.date ?? null, notes: body.notes ?? "" },
    });
    return reply.code(201).send(serialize((await loadPlan(plan.id, uid(req)))!));
  });

  app.get("/plans/:id", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const p = await loadPlan(id, uid(req));
    return p ? serialize(p) : reply.code(404).send({ error: "Plan not found" });
  });

  app.patch("/plans/:id", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const body = planUpdateSchema.parse(req.body);
    if (!(await loadPlan(id, uid(req)))) return reply.code(404).send({ error: "Plan not found" });
    await prisma.plan.update({ where: { id }, data: body });
    return serialize((await loadPlan(id, uid(req)))!);
  });

  app.delete("/plans/:id", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    if (!(await loadPlan(id, uid(req)))) return reply.code(404).send({ error: "Plan not found" });
    await prisma.plan.delete({ where: { id } }); // items cascade; recipes are untouched
    return reply.code(204).send();
  });

  app.post("/plans/:id/items", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const body = itemCreateSchema.parse(req.body);
    const userId = uid(req);
    const plan = await loadPlan(id, userId);
    if (!plan) return reply.code(404).send({ error: "Plan not found" });
    // The recipe must be in this user's own book.
    const recipe = await prisma.recipe.findFirst({ where: { id: body.recipeId, userId }, select: { id: true } });
    if (!recipe) return reply.code(404).send({ error: "Recipe not found" });
    if (plan.items.some((i) => i.recipeId === body.recipeId)) {
      return reply.code(409).send({ error: "This recipe is already in the plan" });
    }
    if (plan.items.length >= MAX_ITEMS_PER_PLAN) {
      return reply.code(409).send({ error: `A plan can have at most ${MAX_ITEMS_PER_PLAN} recipes` });
    }
    await prisma.planItem.create({ data: { planId: id, recipeId: body.recipeId, course: body.course } });
    return reply.code(201).send(serialize((await loadPlan(id, userId))!));
  });

  // Create a basic recipe with AI from a title/description, save it to the book,
  // and add it to the plan under the chosen course.
  app.post("/plans/:id/items/generate", { preHandler: auth, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const body = generateItemSchema.parse(req.body);
    const userId = uid(req);
    // Check the plan before spending an AI call.
    const plan = await loadPlan(id, userId);
    if (!plan) return reply.code(404).send({ error: "Plan not found" });
    if (plan.items.length >= MAX_ITEMS_PER_PLAN) {
      return reply.code(409).send({ error: `A plan can have at most ${MAX_ITEMS_PER_PLAN} recipes` });
    }
    const content = await generateRecipeFromText({
      title: body.title, description: body.description, course: body.course, servings: body.servings,
    });
    const recipe = await prisma.$transaction(async (tx) => {
      const r = await createAiRecipe(tx, userId, content);
      await tx.planItem.create({ data: { planId: id, recipeId: r.id, course: body.course } });
      return r;
    });
    await maybeAutoGeneratePicture(prisma, userId, recipe);
    await maybeAutoEstimateCalories(prisma, userId, recipe);
    return reply.code(201).send({ plan: serialize((await loadPlan(id, userId))!), recipeId: recipe.id });
  });

  app.patch("/plans/:id/items/:itemId", { preHandler: auth }, async (req, reply) => {
    const { id, itemId } = itemParams.parse(req.params);
    const body = itemUpdateSchema.parse(req.body);
    const plan = await loadPlan(id, uid(req));
    if (!plan || !plan.items.some((i) => i.id === itemId)) return reply.code(404).send({ error: "Item not found" });
    await prisma.planItem.update({ where: { id: itemId }, data: { course: body.course } });
    return serialize((await loadPlan(id, uid(req)))!);
  });

  app.delete("/plans/:id/items/:itemId", { preHandler: auth }, async (req, reply) => {
    const { id, itemId } = itemParams.parse(req.params);
    const plan = await loadPlan(id, uid(req));
    if (!plan || !plan.items.some((i) => i.id === itemId)) return reply.code(404).send({ error: "Item not found" });
    await prisma.planItem.delete({ where: { id: itemId } });
    return serialize((await loadPlan(id, uid(req)))!);
  });

  // Which of the user's plans contain a recipe (for the "Add to plan" sheet).
  app.get("/recipes/:id/plans", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const recipe = await prisma.recipe.findFirst({ where: { id, userId: uid(req) }, select: { id: true } });
    if (!recipe) return reply.code(404).send({ error: "Recipe not found" });
    const items = await prisma.planItem.findMany({ where: { recipeId: id }, select: { planId: true, id: true } });
    return items;
  });

  app.get("/plans/:id/ingredients", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const plan = await loadPlan(id, uid(req));
    return plan ? planIngredients(plan) : reply.code(404).send({ error: "Plan not found" });
  });

  // Mark an ingredient as already owned (have: true) or as needing to be bought (have: false).
  app.put("/plans/:id/ingredients/have", { preHandler: auth }, async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const body = haveSchema.parse(req.body);
    const plan = await loadPlan(id, uid(req));
    if (!plan) return reply.code(404).send({ error: "Plan not found" });
    // Only accept keys that are really in the plan, so the table can't be filled with junk.
    if (!(await planIngredients(plan)).some((i) => i.key === body.key)) {
      return reply.code(404).send({ error: "Ingredient not found in this plan" });
    }
    const where = { planId_key: { planId: id, key: body.key } };
    if (body.have) await prisma.planIngredientHave.upsert({ where, create: { planId: id, key: body.key }, update: {} });
    else await prisma.planIngredientHave.deleteMany({ where: { planId: id, key: body.key } });
    return planIngredients(plan);
  });
}
