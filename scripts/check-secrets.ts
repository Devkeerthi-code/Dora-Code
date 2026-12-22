import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Fails if a real secret from the environment appears in the repo or the build. Prints names and files, never values.
const NAMES = ["OPERATOR_INITIAL_PASSWORD", "MASTER_INITIAL_PASSWORD", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "SMTP_PASS", "DATABASE_URL", "GOOGLE_SERVICE_ACCOUNT_JSON", "CRON_SECRET", "GITHUB_TOKEN"];
const secrets = NAMES.map((name) => ({ name, value: process.env[name]?.trim() ?? "" })).filter((s) => s.value.length >= 6 && !/@(localhost|127\.0\.0\.1)/.test(s.value)); // a local test database has no secret
const SKIP = new Set(["node_modules", ".git", "cache", "test-results", "playwright-report"]);
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (SKIP.has(e.name) ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
// .env files hold the secrets on purpose; git must ignore them instead.
const files = walk(".").filter((f) => !/(^|[\\/])\.env(?!\.example$)[^\\/]*$/.test(f));
let bad = 0;
if (existsSync(".git") && execSync("git ls-files --cached --others --exclude-standard").toString().split("\n").some((f) => /(^|\/)\.env(?!\.example$)/.test(f))) { console.error("An .env file is not ignored by git."); bad++; }
for (const f of files) {
  if (statSync(f).size > 20e6) continue;
  const text = readFileSync(f, "latin1");
  for (const s of secrets) if (text.includes(Buffer.from(s.value).toString("latin1"))) { console.error(`${s.name} found in ${f}`); bad++; }
}
for (const n of ["OPERATOR_INITIAL_PASSWORD", "MASTER_INITIAL_PASSWORD"]) {
  if (!secrets.some((s) => s.name === n)) console.warn(`${n} isn't set here, so it could not be checked.`);
  if (new RegExp(`^${n}=.+`, "m").test(readFileSync(".env.example", "utf8"))) { console.error(`${n} must stay blank in .env.example.`); bad++; }
}
console.log(bad ? `${bad} problem(s) found` : `clean: ${files.length} files checked for ${secrets.length} secrets`);
process.exit(bad ? 1 : 0);
