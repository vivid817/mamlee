import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";

// Requires a local Postgres server with a `cooking_test` database (see README/.env.example).
// Defaults to the current OS user, matching Homebrew Postgres's default trust/peer auth.
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? `postgresql://${os.userInfo().username}@localhost:5432/cooking_test`;

export default function setup() {
  execSync("npx prisma migrate reset --force --skip-generate --skip-seed", {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "pipe",
  });
  return () => {
    fs.rmSync("uploads-test", { recursive: true, force: true });
  };
}
