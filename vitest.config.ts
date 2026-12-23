import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: { alias: { "server-only": at("./tests/empty.ts"), "@": at("./") } },
  // Database tests run only against TEST_DATABASE_URL, so they can never touch the real event.
  test: { include: ["tests/**/*.test.ts"], fileParallelism: false, env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "", DATABASE_TRANSPORT: "", STUDENT_DEFAULT_PASSWORD: "starter-for-tests" } },
});
