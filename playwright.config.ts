import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

const db = process.env.TEST_DATABASE_URL ?? "";
if (!/(127\.0\.0\.1|localhost).*test/.test(db)) throw new Error("Set TEST_DATABASE_URL to a local database with “test” in its name. The end-to-end tests erase it.");
// Throwaway accounts with a new password on every run. Workers inherit these from this first process.
process.env.E2E_PASSWORD ??= randomBytes(9).toString("hex");
process.env.E2E_STARTER ??= randomBytes(6).toString("hex");
const env = {
  DATABASE_URL: db, DATABASE_TRANSPORT: "", REGISTRATION_SHEET_ID: "", GOOGLE_SERVICE_ACCOUNT_JSON: "", SITE_URL: "http://localhost:3100", INSECURE_COOKIES: "1", ANTHROPIC_API_KEY: "not-a-real-key", ANTHROPIC_BASE_URL: "http://127.0.0.1:3199", CRON_SECRET: "e2e", SMTP_HOST: "",
  OPERATOR_EMAIL: "operator@example.com", MASTER_EMAIL: "master@example.com", OPERATOR_INITIAL_PASSWORD: process.env.E2E_PASSWORD, MASTER_INITIAL_PASSWORD: process.env.E2E_PASSWORD, STUDENT_DEFAULT_PASSWORD: process.env.E2E_STARTER,
};
export default defineConfig({
  testDir: "e2e", workers: 1, retries: 0, timeout: 60_000, expect: { timeout: 10_000 }, reporter: "list",
  use: { channel: "chrome", baseURL: "http://localhost:3100", viewport: { width: 390, height: 800 }, actionTimeout: 10_000, trace: "retain-on-failure" },
  webServer: [
    { command: "npx tsx e2e/fake-claude.ts", url: "http://127.0.0.1:3199", env },
    { command: "npx tsx e2e/prepare.ts && npx next start -p 3100", url: "http://localhost:3100/login", env, timeout: 90_000, stdout: "pipe" },
  ],
});
