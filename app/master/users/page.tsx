import { UsersTable, type Account } from "@/components/master";
import { Button, Input } from "@/components/ui";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await pageActor("master");
  const q = ((await searchParams).q ?? "").trim(), like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const users = await sql<Account[]>`select id, email, name, nickname, usn, phone, course, semester, role, is_volunteer, active, must_change_password, mentor_id from users where name ilike ${like} or email ilike ${like} or usn ilike ${like} order by (role = 'student'), name limit 100`;
  const mentors = await sql<{ id: string; name: string }[]>`select id, coalesce(nullif(name, ''), email) as name from users where role = 'mentor' and active order by name`;
  return <><h1 className="text-2xl">People</h1><form className="flex max-w-xl gap-2"><Input name="q" aria-label="Search people" defaultValue={q} placeholder="Search by name, email or USN" /><Button type="submit">Search</Button></form><UsersTable users={[...users]} mentors={[...mentors]} />{users.length === 100 && <p>Showing the first 100. Search to find more.</p>}</>;
}
