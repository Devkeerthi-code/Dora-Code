import { notFound } from "next/navigation";
import { RefreshOn } from "@/components/live";
import { ReviewTable, TaskRow, type Review } from "@/components/operator-tasks";
import { Bar, Card } from "@/components/ui";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
import { closeFinishedTasks } from "@/lib/state";
import type { Task } from "@/lib/types";
export default async function Monitor({ params }: { params: Promise<{ id: string }> }) {
  await pageActor("operator"); await closeFinishedTasks();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [[task], rows, missing, [twist]] = await Promise.all([sql<Task[]>`select * from tasks where id = ${id}`,
    sql`select s.*, u.name, u.email, u.usn, j.status job, j.error job_error, j.evidence, g.submission_id gid, g.attempt, g.creativity, g.checklist, g.feedback gfeedback, g.notes, g.flags, g.override_points, g.approved_at, g.best_rank, g.graded_by, g.submission_version
      from submissions s join users u on u.id = s.user_id left join grading_jobs j on j.submission_id = s.id left join gradings g on g.submission_id = s.id where s.task_id = ${id} order by g.approved_at is not null, s.submitted_at`,
    sql<{ name: string; email: string }[]>`select name, email from users u where role = 'student' and active and not exists (select 1 from submissions s where s.user_id = u.id and s.task_id = ${id}) order by name`, sql<{ id: string; title: string; fired_at: Date | null }[]>`select id, title, fired_at from twists where task_id = ${id} limit 1`]);
  if (!task) notFound();
  const review: Review[] = rows.map((r) => ({ id: r.id, name: r.name || r.email, email: r.email, usn: r.usn, answers: r.answers, submitted_at: r.submitted_at.toISOString(), status: r.status, points: r.points, version: r.version, job: r.job, job_error: r.job_error, evidence: r.evidence,
    grading: r.gid ? { attempt: Number(r.attempt), creativity: Number(r.creativity), checklist: r.checklist, feedback: r.gfeedback, notes: r.notes, flags: r.flags, override_points: r.override_points, approved: !!r.approved_at, best_rank: r.best_rank, graded_by: r.graded_by, stale: r.submission_version !== r.version } : null }));
  const total = review.length + missing.length, graded = review.filter((r) => r.grading && !r.grading.stale).length;
  return <><RefreshOn types={["event", "grading"]} /><h1 className="text-2xl">Monitor</h1><TaskRow task={task} now={Date.now()} twist={twist} />
    <div className="grid gap-4 sm:grid-cols-2"><Card><p className="mb-2 font-bold" data-testid="submitted-count">{review.length} of {total} submitted, {missing.length} to go</p><Bar value={total ? review.length / total : 0} label="Submitted" /></Card><Card><p className="mb-2 font-bold">{graded} of {review.length} graded</p><Bar value={review.length ? graded / review.length : 0} label="Graded" /></Card></div>
    <ReviewTable task={{ id: task.id, title: task.title, fields: task.fields, max_points: task.max_points }} rows={review} missing={[...missing]} /></>;
}
