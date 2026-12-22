import { Button, Input } from "@/components/ui";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
import { when } from "@/lib/utils";
const show = (v: unknown) => (v == null || (typeof v === "object" && !Object.keys(v).length) ? "" : typeof v === "string" ? v : JSON.stringify(v)).slice(0, 300);
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await pageActor("master");
  const q = ((await searchParams).q ?? "").trim(), like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = await sql`select * from audit_log where actor_email ilike ${like} or action ilike ${like} or target ilike ${like} order by id desc limit 300`;
  return <><h1 className="text-2xl">Audit log</h1><form className="flex max-w-xl gap-2"><Input name="q" aria-label="Search the log" defaultValue={q} placeholder="Search by person or action" /><Button type="submit">Search</Button></form>
    <div className="overflow-x-auto rounded-card border-2 border-line bg-card"><table className="w-full min-w-[820px] text-left text-sm"><thead className="bg-soft"><tr>{["When", "Who", "What", "About", "Before", "After"].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.id} className="border-t border-line align-top"><td className="p-2 whitespace-nowrap">{when(r.created_at)}</td><td className="p-2">{r.actor_email}</td><td className="p-2 font-bold">{r.action}</td><td className="p-2">{r.target}</td><td className="max-w-56 p-2 [overflow-wrap:anywhere]">{show(r.before)}</td><td className="max-w-56 p-2 [overflow-wrap:anywhere]">{show(r.after)}</td></tr>)}</tbody></table></div></>;
}
