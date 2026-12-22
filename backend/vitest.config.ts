import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    globalSetup: ["test/globalSetup.ts"],
    fileParallelism: false,
    env: {
      DATABASE_URL: "file:./test.db",
      JWT_SECRET: "test-secret-test-secret-test-secret",
      UPLOAD_DIR: "uploads-test",
      ANTHROPIC_API_KEY: "test",
      OPENAI_API_KEY: "",
    },
  },
});
