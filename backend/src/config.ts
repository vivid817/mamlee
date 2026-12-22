import "dotenv/config";
import path from "node:path";

export const config = {
  port: Number(process.env.PORT ?? 3000),
  jwtSecret: process.env.JWT_SECRET ?? "",
  anthropicKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-6",
  openaiKey: process.env.OPENAI_API_KEY ?? "",
  openaiImageModel: process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-2.6-flare",
  // low | medium | high. Medium looks like a real food photo at a modest cost.
  openaiImageQuality: process.env.OPENAI_IMAGE_QUALITY ?? "medium",
  uploadDir: path.resolve(process.env.UPLOAD_DIR ?? "uploads"),
  maxImageBytes: 10 * 1024 * 1024,
};

if (!config.jwtSecret || config.jwtSecret.length < 16) {
  throw new Error("JWT_SECRET must be set (at least 16 characters). See .env.example.");
}
