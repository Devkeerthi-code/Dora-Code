import "server-only";
import { applyPoints, inBatches } from "./award";
import { sql } from "./db";
import { Friendly } from "./errors";

const WORDS: Record<string, string> = { users: "people", credentials: "passwords", files: "pictures", tasks: "missions", task_private: "mission notes", twists: "twists", gradings: "grades",
  announcements: "announcements", timeline_items: "the timeline", help_tickets: "help requests", badges: "badges", finale_unlocks: "finale steps", site_settings: "settings",
  content_blocks: "page text", site_versions: "saved looks", certificates: "certificates" };
/** Puts back everything one staff action changed, as part of the current (undo) action. Returns the students it touched. */
export async function undoChanges(actionId: string, actor: { id: string; email: string; role: string }) {
  const [a] = await sql`select id, action, target, access, undone_by, after from audit_log where action_id = ${actionId} order by id limit 1`;
  if (a?.undone_by) throw new Friendly("That has already been undone.");
  if (a?.access === "master" && actor.role !== "master") throw new Friendly("Only the master operator can undo this.");
  const rows = await sql`select tbl, pk, old, new from undo_action(${actionId})`.catch((e: { code?: string; message?: string }) => {
    if (e.code !== "P0001") throw e;
    const [, why, what = ""] = (e.message ?? "").split(":");
    throw new Friendly(why === "changed" ? `This can't be undone, because ${what.split(", ").map((t) => WORDS[t] ?? t).join(" and ")} changed again since. Undo the later change first.`
      : why === "haswork" ? "Students have already sent work for this, so undoing it would delete their work."
      : why === "nothing" ? "There's nothing to undo here." : "This couldn't be undone. Nothing was changed.");
  });
  // Points follow the grades as they are now, so work them out again for every piece of work touched.
  const subs = [...new Set(rows.filter((r) => r.tbl === "gradings" || r.tbl === "submissions").map((r) => (r.pk as Record<string, string>).submission_id ?? (r.pk as Record<string, string>).id))];
  await inBatches(subs, 1, (s) => applyPoints(s, actor));
  // Kept for the record and so the undo itself can be undone.
  await sql`select set_config('mp.access', ${a?.access ?? "operator"}, true)`;
  const label = a ? (a.action.startsWith("undone: ") ? a.action.slice(8) : `undone: ${a.action}`) : "a change undone";
  await sql`insert into audit_log(actor_id, actor_email, action, target, after) values (${actor.id}, ${actor.email}, ${label}, ${a?.target ?? ""}, ${sql.json({ undid: a?.id ?? null })})`;
  if (a) {
    await sql`update audit_log set undone_by = (select max(id) from audit_log where action_id = nullif(current_setting('mp.action_id'), '')::uuid) where id = ${a.id}`;
    if (a.after?.undid) await sql`update audit_log set undone_by = null where id = ${a.after.undid}`; // undoing an undo brings the first change back
  }
  const students = rows.map((r) => (r.new ?? r.old)?.user_id ?? (r.tbl === "users" ? (r.pk as Record<string, string>).id : null)).filter(Boolean) as string[];
  return [...new Set(students)];
}
