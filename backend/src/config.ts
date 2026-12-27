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
  // Number of recipes per user that get a picture auto-generated for free on creation.
  // After this, users must tap "Generate picture" themselves.
  autoGeneratePictureLimit: Number(process.env.AUTO_GENERATE_PICTURE_LIMIT ?? 5),
  // Number of recipes per user that get calories auto-estimated for free on creation.
  // After this, users must tap "Estimate calories" themselves.
  autoEstimateCaloriesLimit: Number(process.env.AUTO_ESTIMATE_CALORIES_LIMIT ?? 5),
  // Object storage (S3-compatible, e.g. Cloudflare R2). When s3Bucket is unset, photos
  // are stored on local disk under uploadDir instead (used for local dev).
  s3Bucket: process.env.S3_BUCKET ?? "",
  s3Region: process.env.S3_REGION ?? "auto",
  s3Endpoint: process.env.S3_ENDPOINT ?? "",
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
  // Public base URL that serves objects from the bucket (R2 public bucket URL,
  // or a CDN domain in front of it). Required when s3Bucket is set.
  s3PublicUrl: process.env.S3_PUBLIC_URL ?? "",
  // iOS bundle id, used to verify Apple In-App Purchase transactions belong to this app.
  iosBundleId: process.env.IOS_BUNDLE_ID ?? "com.mamlee.isear",
  // "Sandbox" while testing with TestFlight/sandbox testers, "Production" once live.
  // Purchases made in the other environment are rejected.
  appleIapEnvironment: process.env.APPLE_IAP_ENVIRONMENT ?? "Sandbox",
};

if (!config.jwtSecret || config.jwtSecret.length < 16) {
  throw new Error("JWT_SECRET must be set (at least 16 characters). See .env.example.");
}

if (config.s3Bucket && (!config.s3Endpoint || !config.s3AccessKeyId || !config.s3SecretAccessKey || !config.s3PublicUrl)) {
  throw new Error(
    "S3_BUCKET is set but S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, or S3_PUBLIC_URL is missing.",
  );
}
