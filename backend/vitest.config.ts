import os from "node:os";
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    globalSetup: ["test/globalSetup.ts"],
    fileParallelism: false,
    env: {
      // Local Postgres test DB. Override with TEST_DATABASE_URL if your setup differs
      // (e.g. a different user/password), see .env.example.
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? `postgresql://${os.userInfo().username}@localhost:5432/cooking_test`,
      JWT_SECRET: "test-secret-test-secret-test-secret",
      UPLOAD_DIR: "uploads-test",
      ANTHROPIC_API_KEY: "test",
      OPENAI_API_KEY: "",
    },
  },
});
