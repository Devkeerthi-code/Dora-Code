import "server-only";
import { applyPoints } from "./award";
import { sql } from "./db";
import { Friendly } from "./errors";
import { marksOutOf, toScores } from "./marks";
import type { Weights } from "./types";

export type MarkInput = { id: string; version: number; mission: number; creativity: number; feedback: string };
/** A mentor marks one of their own students' work. It counts at once: points, leaderboard and badges. */
export async function markWork(mentor: { id: string; name: string; email: string }, i: MarkInput) {
  const [s] = await sql`select s.version, t.status, t.title, t.max_points, t.weights, u.name, u.mentor_id from submissions s join tasks t on t.id = s.task_id join users u on u.id = s.user_id where s.id = ${i.id}`;
  if (!s || s.mentor_id !== mentor.id) throw new Friendly("That student isn't in your group.");
  if (s.status !== "live" && s.status !== "closed") throw new Friendly("This mission isn't open for marking.");
  // Marks belong to the version the mentor read, never to one they haven't seen.
  if (s.version !== i.version) throw new Friendly("They just sent a new version. Have a look at it, then mark again.");
  const out = marksOutOf(s.max_points, s.weights as Weights);
  if (i.mission > out.mission || i.creativity > out.creativity) throw new Friendly(`Mission marks go up to ${out.mission}, creativity up to ${out.creativity}.`);
  const score = toScores(i, out);
  await sql`insert into gradings(submission_id, submission_version, attempt, creativity, feedback, notes, graded_by, approved_at, approved_by)
    values (${i.id}, ${s.version}, ${score.attempt}, ${score.creativity}, ${i.feedback || "Your mentor has marked this mission. Great effort!"}, ${`Marked by ${mentor.name || mentor.email}`}, 'mentor', now(), ${mentor.id})
    on conflict (submission_id) do update set attempt = excluded.attempt, creativity = excluded.creativity, feedback = excluded.feedback, notes = excluded.notes, checklist = '[]', flags = '{}',
      graded_by = 'mentor', approved_at = now(), approved_by = excluded.approved_by, created_at = now(),
      override_points = case when gradings.submission_version = excluded.submission_version then gradings.override_points end, submission_version = excluded.submission_version`;
  await sql`update grading_jobs set status = 'done', error = null where submission_id = ${i.id} and status in ('pending','failed')`;
  await applyPoints(i.id, mentor);
  return { student: s.name as string, title: s.title as string };
}
