import { execSync } from "node:child_process";
import postgres from "postgres";

const url = process.env.DATABASE_URL!;
if (!/(127\.0\.0\.1|localhost).*test/.test(url)) throw new Error("not a test database");
const sql = postgres(url, { max: 1, onnotice: () => {} });
await sql`drop schema public cascade`;
await sql`create schema public`;
await sql.end();
for (const s of ["migrate", "seed-event", "seed-admins"]) execSync(`npx tsx scripts/${s}.ts`, { stdio: "inherit" });
