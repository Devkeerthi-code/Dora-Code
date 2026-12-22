import { z } from "zod";
import { audit, handler, parse } from "@/lib/action";
import { requireActor } from "@/lib/auth";
import { sql } from "@/lib/db";
import { toCsv } from "@/lib/registrations";
import { freshSettings } from "@/lib/site";
import type { TaskField } from "@/lib/types";

export const GET = handler(async (req) => {
  const actor = await requireActor("operator"), q = new URL(req.url).searchParams, what = parse(z.enum(["overall", "task", "feedback"]), q.get("what"));
  let rows: unknown[][];
  if (what === "overall") {
    const tasks = await sql`select id, title from tasks where exists (select 1 from point_ledger l where l.task_id = tasks.id) order by mission_number nulls last, title`;
    const people = await sql`select u.id, u.name, u.email, u.usn, u.course, u.semester, u.phone, coalesce(sum(l.points),0)::int total, coalesce(jsonb_object_agg(l.task_id, l.p) filter (where l.task_id is not null), '{}') by_task
      from users u left join (select user_id, task_id, sum(points)::int points, sum(points)::int p from point_ledger group by 1,2) l on l.user_id = u.id where u.role = 'student' group by u.id order by total desc, u.name`;
    rows = [["Place", "Name", "Email", "USN", "Course", "Semester", "Phone", "Total Doracakes", ...tasks.map((t) => t.title)], ...people.map((p) => [1 + people.filter((x) => x.total > p.total).length, p.name, p.email, p.usn, p.course, p.semester, p.phone, p.total, ...tasks.map((t) => p.by_task[t.id] ?? 0)])];
  } else if (what === "task") {
    const id = parse(z.uuid(), q.get("id")), [t] = await sql`select title, fields from tasks where id = ${id}`, fields = (t?.fields ?? []) as TaskField[];
    const subs = await sql`select u.name, u.email, u.usn, s.*, g.attempt, g.creativity, g.notes, g.flags, g.best_rank from submissions s join users u on u.id = s.user_id left join gradings g on g.submission_id = s.id where s.task_id = ${id} order by s.points desc nulls last, u.name`;
    rows = [["Name", "Email", "USN", "First submitted", "Last submitted", "Status", "Doracakes", "Attempt", "Creativity", "Best answer place", "Feedback", "Notes", "Flags", ...fields.map((f) => f.label)],
      ...subs.map((s) => [s.name, s.email, s.usn, s.first_submitted_at, s.submitted_at, s.status, s.points, s.attempt, s.creativity, s.best_rank, s.feedback, s.notes, (s.flags ?? []).join("; "), ...fields.map((f) => (f.type === "image" ? (s.answers[f.id] ? "(picture)" : "") : [s.answers[f.id] ?? ""].flat().join("; ")))])];
  } else {
    const { questions } = (await freshSettings()).feedback;
    const res = await sql`select u.name, u.email, f.* from feedback_responses f join users u on u.id = f.user_id order by f.created_at`;
    rows = [["Name", "Email", "Sent", ...questions.map((x) => x.label)], ...res.map((r) => [r.name, r.email, r.created_at, ...questions.map((x) => [r.answers[x.id] ?? ""].flat().join("; "))])];
  }
  await audit(actor, "results exported", what);
  return new Response(toCsv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="dora-code-${what}.csv"` } });
});
