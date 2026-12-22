import { PeopleTable, type Person } from "@/components/operator";
import { Button, Input } from "@/components/ui";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
export default async function Points({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await pageActor("operator");
  const q = ((await searchParams).q ?? "").trim(), like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const [people, badges] = await Promise.all([sql<Person[]>`select u.id, u.name, u.email, u.usn, (select coalesce(sum(points),0)::int from point_ledger where user_id = u.id) total, array(select step from finale_unlocks where user_id = u.id) unlocks from users u where u.role = 'student' and (u.name ilike ${like} or u.email ilike ${like} or u.usn ilike ${like}) order by u.name limit 100`, sql<{ key: string; name: string }[]>`select key, name from badges order by sort`]);
  return <><h1 className="text-2xl">People and points</h1><form className="flex max-w-xl gap-2"><Input name="q" aria-label="Search students" defaultValue={q} placeholder="Search by name, email or USN" /><Button type="submit">Search</Button></form><PeopleTable people={[...people]} badges={[...badges]} />{people.length === 100 && <p>Showing the first 100. Search to find more.</p>}</>;
}
