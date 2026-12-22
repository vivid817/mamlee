import { execSync } from "node:child_process";
import fs from "node:fs";

export default function setup() {
  fs.rmSync("prisma/test.db", { force: true });
  fs.rmSync("prisma/test.db-journal", { force: true });
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: "file:./test.db" }, stdio: "pipe" });
  return () => {
    fs.rmSync("prisma/test.db", { force: true });
    fs.rmSync("uploads-test", { recursive: true, force: true });
  };
}
