import { RefreshOn } from "@/components/live";
import { UndoList, type Change } from "@/components/undo-list";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
export const metadata = { title: "Recent changes" };
export default async function Page() {
  const u = await pageActor("operator");
  // Only changes that recorded something to put back; the first audit row of an action names it.
  const rows = await sql`select distinct on (a.action_id) a.id, a.action_id, a.created_at::text at, a.actor_email who, a.action what, a.target, a.undone_by is not null undone, a.access
    from audit_log a where a.action_id is not null and exists (select 1 from change_log c where c.action_id = a.action_id) order by a.action_id, a.id`;
  const changes: Change[] = rows.map((r) => ({ id: r.id, action_id: r.action_id, at: r.at, who: r.who, what: r.what, target: r.target, undone: r.undone, locked: r.access === "master" && u.role !== "master" }))
    .sort((a, b) => b.id - a.id).slice(0, 200);
  return <><h1 className="text-2xl">Recent changes</h1>
    <p className="max-w-2xl">Every change by staff, newest first. <strong>Undo</strong> puts back exactly what that change did. If something changed the same thing later, undo the later change first.</p>
    <RefreshOn types={["event", "site", "grading", "people", "finale"]} /><UndoList changes={changes} /></>;
}
