import { createHash } from "node:crypto";
import { AiOutputError, AiUnavailableError } from "./ai.js";
import { config } from "./config.js";

export type DishInfo = {
  title: string;
  description?: string;
  cuisine?: string;
  ingredients?: { name: string }[];
};

/** Builds a food-photography prompt. Recipe text is untrusted, so it is length-limited and quoted. */
export function buildDishPrompt(d: DishInfo): string {
  const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);
  const ingredients = (d.ingredients ?? []).slice(0, 8).map((i) => clip(i.name, 40)).filter(Boolean);
  return [
    "Appetising, realistic food photograph of a finished home-cooked dish, plated and ready to eat.",
    "Natural soft daylight, shallow depth of field, shot from a 45-degree angle on a simple table.",
    "No people, no hands, no text, no labels, no logos, no watermark.",
    `Dish: "${clip(d.title, 120)}".`,
    d.cuisine ? `Cuisine: ${clip(d.cuisine, 40)}.` : "",
    d.description ? `About the dish: "${clip(d.description, 300)}".` : "",
    ingredients.length ? `Main ingredients: ${ingredients.join(", ")}.` : "",
  ].filter(Boolean).join(" ");
}

/** Generates a JPEG picture of the dish. Throws AiUnavailableError if no key is configured. */
export async function generateDishImage(d: DishInfo, userId: string): Promise<Buffer> {
  if (!config.openaiKey) {
    throw new AiUnavailableError("OPENAI_API_KEY is not configured on the server");
  }
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { authorization: `Bearer ${config.openaiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: config.openaiImageModel,
        prompt: buildDishPrompt(d),
        n: 1,
        size: "1024x1024",
        quality: config.openaiImageQuality,
        output_format: "jpeg",
        // Lets OpenAI attribute abuse to an end user without us sending their identity.
        safety_identifier: createHash("sha256").update(userId).digest("hex").slice(0, 32),
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new AiOutputError("Could not reach the image service");
  }
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    const msg = data?.error?.message ? String(data.error.message).slice(0, 200) : `status ${res.status}`;
    // Content-policy refusals come back as 400s; surface them as a readable message.
    throw new AiOutputError(`The image service refused the request: ${msg}`);
  }
  const b64 = data?.data?.[0]?.b64_json;
  if (typeof b64 !== "string" || !b64) throw new AiOutputError("The image service returned no picture");
  return Buffer.from(b64, "base64");
}
