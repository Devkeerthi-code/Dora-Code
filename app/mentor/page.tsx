import { RefreshOn } from "@/components/live";
import { MentorBoard, type MentorStudent, type MentorSub, type MentorTask } from "@/components/mentor";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";

export default async function Page() {
  const u = await pageActor("mentor");
  const [tasks, students, subs] = await Promise.all([
    sql<MentorTask[]>`select id, mission_number, title, status, max_points, weights, floor_percent, fields from tasks where status in ('live','closed') order by released_at desc nulls last`,
    sql<MentorStudent[]>`select id, name, usn, seat from users where mentor_id = ${u.id} and role = 'student' and active order by name`,
    // Only this mentor's students, so a mentor never sees anybody else's work.
    sql<MentorSub[]>`select s.id, s.task_id, s.user_id, s.answers, s.version, s.submitted_at::text, s.points, j.evidence,
        case when g.submission_id is null then null else json_build_object('attempt', g.attempt, 'creativity', g.creativity, 'feedback', g.feedback, 'graded_by', g.graded_by, 'version', g.submission_version, 'override_points', g.override_points) end grading
      from submissions s join users st on st.id = s.user_id left join gradings g on g.submission_id = s.id and g.approved_at is not null left join grading_jobs j on j.submission_id = s.id
      join tasks t on t.id = s.task_id where st.mentor_id = ${u.id} and t.status in ('live','closed')`,
  ]);
  return <><RefreshOn types={["event", "grading"]} /><h1 className="text-2xl">My students ({students.length})</h1>
    <MentorBoard tasks={tasks} students={students} subs={subs.map((s) => ({ ...s, grading: s.grading && { ...s.grading, attempt: Number(s.grading.attempt), creativity: Number(s.grading.creativity) } }))} /></>;
}
