import postgres from "postgres";
import { hashPassword } from "../lib/passwords";

// Makes load-1@example.com ... for the load test. Run it only against a test database or a Neon branch.
const url = process.env.DATABASE_URL ?? "", count = Number(process.env.USERS ?? 1000), password = process.env.LOAD_PASSWORD;
if (!password || process.env.LOAD_TEST_DATABASE !== "yes") { console.error("Set LOAD_PASSWORD, and LOAD_TEST_DATABASE=yes to confirm this isn't the real event database."); process.exit(1); }
const sql = postgres(url, { prepare: false, max: 1 }), hash = await hashPassword(password);
await sql`insert into users(email, name, nickname, must_change_password, profile_completed) select 'load-' || n || '@example.com', 'Load ' || n, 'Load ' || n, false, true from generate_series(1, ${count}) n on conflict do nothing`;
await sql`insert into credentials(user_id, password_hash) select id, ${hash} from users where email like 'load-%@example.com' on conflict (user_id) do update set password_hash = excluded.password_hash`;
const [t] = await sql`select id from tasks where title = 'Load test mission'`;
if (!t) await sql`insert into tasks(title, status, released_at, duration_seconds, fields) values ('Load test mission', 'live', now(), 86400, '[{"id":"answer","type":"long_text","label":"Your answer","required":true}]')`;
console.log(`${count} students ready`);
await sql.end();
