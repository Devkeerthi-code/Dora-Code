import { readdirSync, readFileSync } from "node:fs";
import postgres from "postgres";

// DDL uses the direct (non-pooler) endpoint.
const sql = postgres(process.env.DATABASE_URL!.replace("-pooler.", "."), { max: 1, onnotice: () => {} });
await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
await sql`alter table schema_migrations enable row level security`;
const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
for (const name of readdirSync("db/migrations").filter((f) => f.endsWith(".sql")).sort()) {
  if (done.has(name)) continue;
  await sql.begin(async (tx) => {
    await tx.unsafe(readFileSync(`db/migrations/${name}`, "utf8"));
    await tx`insert into schema_migrations(name) values (${name})`;
  });
  console.log("applied", name);
}
console.log("database is up to date");
await sql.end();
