import postgres from "postgres";
import { hashPassword } from "../lib/passwords";

// Creates or updates the operator and master accounts. Safe to run again. Never prints a password.
const env = process.env, sql = postgres(env.DATABASE_URL!, { prepare: false, max: 1 });
const admins = [["operator", env.OPERATOR_EMAIL, env.OPERATOR_INITIAL_PASSWORD], ["master", env.MASTER_EMAIL, env.MASTER_INITIAL_PASSWORD]] as const;
let missing = false;
for (const [role, rawEmail, password] of admins) {
  const email = rawEmail?.trim().toLowerCase();
  if (!email || !password || password.length < 8) { console.error(`${role}: skipped. Set the email and a password of at least 8 characters in .env.local.`); missing = true; continue; }
  const hash = await hashPassword(password);
  await sql.begin(async (tx) => {
    const [u] = await tx`insert into users(email, role, name, nickname, must_change_password, profile_completed) values (${email}, ${role}, ${role === "master" ? "Master operator" : "Operator"}, ${role === "master" ? "Master" : "Operator"}, false, true)
      on conflict (email) do update set role = excluded.role, active = true, must_change_password = false, profile_completed = true returning id`;
    await tx`insert into credentials(user_id, password_hash) values (${u.id}, ${hash}) on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now()`;
    await tx`delete from sessions where user_id = ${u.id}`;
  });
  console.log(`${role}: ready`);
}
await sql.end();
process.exit(missing ? 1 : 0);
