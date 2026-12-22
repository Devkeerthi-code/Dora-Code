import { randomInt } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { hashPassword } from "../lib/passwords";

// Creates the mentor accounts and gives every student without an active mentor to the mentor with the fewest students.
// Safe to run again: existing mentors keep their passwords, assigned students keep their mentor.
// Usage: tsx --env-file=.env.local scripts/setup-mentors.ts <folder for the logins file>
const out = process.argv[2];
if (!out) { console.error("Give a folder for the mentor logins file, outside the project."); process.exit(1); }
const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 });
// shortcut: placeholder mentors until the organisers send real names; rename them in the database or here and rerun.
const MENTORS = Array.from({ length: 6 }, (_, i) => ({ name: `Mentor ${i + 1}`, email: `mentor${i + 1}@dora-code.local` }));
const READABLE = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/O/1/l/i, easy to read aloud

mkdirSync(out, { recursive: true });
for (const m of MENTORS) {
  const [had] = await sql`select id from users where email = ${m.email}`;
  if (had) continue;
  const password = Array.from({ length: 10 }, () => READABLE[randomInt(READABLE.length)]).join("");
  await sql.begin(async (tx) => {
    const [u] = await tx`insert into users(email, role, name, nickname, must_change_password, profile_completed) values (${m.email}, 'mentor', ${m.name}, ${m.name}, false, true) returning id`;
    await tx`insert into credentials(user_id, password_hash) values (${u.id}, ${await hashPassword(password)})`;
  });
  // Written to a file for the organisers to hand out, never printed.
  appendFileSync(join(out, "mentor-logins.txt"), `${m.name}\t${m.email}\t${password}\n`);
  console.log(`${m.name}: created`);
}

const [{ moved }] = await sql`select assign_mentors() moved`; // see db/migrations/003_assign_mentors.sql
console.log(`${moved} students given a mentor`);
for (const m of await sql`select u.name, (select count(*)::int from users s where s.mentor_id = u.id and s.role = 'student' and s.active) n from users u where u.role = 'mentor' and u.active order by u.name`)
  console.log(`${m.name}: ${m.n} students`);
await sql.end();
