import { RefreshOn } from "@/components/live";
import { HelpQueue } from "@/components/operator";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
export default async function Help() {
  const me = await pageActor("staff");
  const rows = await sql`select h.id, h.status, u.name, h.seat, h.issue, t.title task, v.name volunteer, h.created_at, h.tip, h.notes, h.claimed_by from help_tickets h join users u on u.id = h.user_id left join tasks t on t.id = h.task_id left join users v on v.id = h.claimed_by where h.status in ('waiting','claimed') order by h.created_at`;
  return <><RefreshOn types={["help"]} /><h1 className="text-2xl">Help queue ({rows.length})</h1><HelpQueue me={me.id} now={Date.now()} rows={rows.map((r) => ({ ...r, created_at: r.created_at.toISOString() })) as Parameters<typeof HelpQueue>[0]["rows"]} /></>;
}
