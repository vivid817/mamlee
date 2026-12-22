import "dotenv/config";
import path from "node:path";

export const config = {
  port: Number(process.env.PORT ?? 3000),
  jwtSecret: process.env.JWT_SECRET ?? "",
  anthropicKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5",
  uploadDir: path.resolve(process.env.UPLOAD_DIR ?? "uploads"),
  maxImageBytes: 10 * 1024 * 1024,
};

if (!config.jwtSecret || config.jwtSecret.length < 16) {
  throw new Error("JWT_SECRET must be set (at least 16 characters). See .env.example.");
}
