import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { processQueue } from "@/lib/grading";
import { sql } from "@/lib/db";
import { markWork } from "@/lib/mentors";

const total = async (u: string) => (await sql`select coalesce(sum(points),0)::int n from point_ledger where user_id = ${u}`)[0].n as number;
const counts = async () => (await sql`select m.name, count(s.id)::int n from users m left join users s on s.mentor_id = m.id and s.role = 'student' and s.active where m.role = 'mentor' group by m.name order by m.name`).map((r) => r.n);

describe.skipIf(!process.env.TEST_DATABASE_URL)("mentors", () => {
  let m1: { id: string; name: string; email: string }, m2: typeof m1, ana: string, ben: string, task: string, sub: string;
  beforeAll(async () => {
    if (!/(127\.0\.0\.1|localhost).*test/.test(process.env.DATABASE_URL!)) throw new Error("Tests erase data, so TEST_DATABASE_URL must be a local database with “test” in its name.");
  });
  beforeEach(async () => {
    await sql`truncate users, tasks, badges, sync_runs, site_settings, audit_log restart identity cascade`;
    [m1, m2] = (await sql`insert into users(email, name, role) values ('m1@example.com','Mentor A','mentor'), ('m2@example.com','Mentor B','mentor') returning id, name, email`) as unknown as (typeof m1)[];
    [ana, ben] = (await sql`insert into users(email, name, course) values ('ana@example.com','Ana','CSE'), ('ben@example.com','Ben','ECE') returning id`).map((r) => r.id);
    await sql`select assign_mentors()`;
    await sql`update users set mentor_id = ${m1.id} where id = ${ana}`;
    await sql`update users set mentor_id = ${m2.id} where id = ${ben}`;
    [{ id: task }] = await sql`insert into tasks(title, status, max_points, released_at) values ('Test mission','live',100, now() - interval '1 minute') returning id`;
    [{ id: sub }] = await sql`insert into submissions(task_id, user_id, answers) values (${task}, ${ana}, '{"a":"work"}') returning id`;
  });
  afterAll(() => sql.end());

  it("puts a mentor's marks straight onto the leaderboard", async () => {
    await markWork(m1, { id: sub, version: 1, mission: 50, creativity: 15, feedback: "" });
    expect(await total(ana)).toBe(85); // 20 taking part + 50 + 15; the speed bonus comes when the mission closes
    const [g] = await sql`select graded_by, approved_by, feedback from gradings where submission_id = ${sub}`;
    expect([g.graded_by, g.approved_by]).toEqual(["mentor", m1.id]);
    expect(g.feedback).toMatch(/mentor/);
    await markWork(m1, { id: sub, version: 1, mission: 20, creativity: 0, feedback: "Try again" }); // marking again replaces, never adds
    expect(await total(ana)).toBe(60); // 20 + 10, topped up to the 60% effort floor
  });
  it("refuses another mentor's student, marks over the limit, unseen versions and closed-off missions", async () => {
    const no = (i: Partial<Parameters<typeof markWork>[1]>, who = m1) => expect(markWork(who, { id: sub, version: 1, mission: 10, creativity: 5, feedback: "", ...i })).rejects.toThrow();
    await no({}, m2);
    await no({ mission: 51 });
    await no({ creativity: 16 });
    await sql`update submissions set version = 2 where id = ${sub}`;
    await no({ version: 1 });
    await sql`update tasks set status = 'draft' where id = ${task}`;
    await no({ version: 2 });
    expect(await total(ana)).toBe(0);
  });
  it("shares students out evenly, keeps existing groups, and rehomes students of a mentor who leaves", async () => {
    await sql`insert into users(email, name, course) select 's' || g || '@example.com', 'S' || g, 'CSE' from generate_series(1, 7) g`;
    await sql`insert into users(email, name, role, active) values ('gone@example.com', 'Gone', 'student', false)`;
    expect((await sql`select assign_mentors() n`)[0].n).toBe(7);
    expect(await counts()).toEqual([5, 4]);
    expect((await sql`select mentor_id from users where id = ${ana}`)[0].mentor_id).toBe(m1.id); // unchanged
    expect((await sql`select mentor_id from users where email = 'gone@example.com'`)[0].mentor_id).toBeNull(); // switched-off students are left alone
    expect((await sql`select assign_mentors() n`)[0].n).toBe(0); // running it again changes nothing
    await sql`update users set active = false where id = ${m2.id}`;
    expect((await sql`select assign_mentors() n`)[0].n).toBe(4);
    expect((await sql`select count(*)::int n from users where role = 'student' and active and mentor_id is distinct from ${m1.id}`)[0].n).toBe(0);
  });
  it("keeps a mentor's marks when the AI grades the same work later", async () => {
    await markWork(m1, { id: sub, version: 1, mission: 50, creativity: 15, feedback: "From your mentor" });
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("GEMINI_API_KEY", "test-key");
    const grade = { attempt: 0.1, creativity: 0, checklist: [], feedback_for_student: "From the AI", notes_for_operator: "", flags: [] };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(grade) }] }, finishReason: "STOP" }] })));
    try {
      await sql`insert into grading_jobs(submission_id) values (${sub}) on conflict (submission_id) do update set status = 'pending', run_after = now()`;
      await processQueue(10_000);
      expect((await sql`select status from grading_jobs where submission_id = ${sub}`)[0].status).toBe("done");
      expect((await sql`select feedback, graded_by from gradings where submission_id = ${sub}`)[0]).toEqual({ feedback: "From your mentor", graded_by: "mentor" });
      expect(await total(ana)).toBe(85);
    } finally { vi.unstubAllEnvs(); vi.unstubAllGlobals(); }
  }, 20_000);
  it("does nothing when there are no mentors", async () => {
    await sql`delete from users where role = 'mentor'`;
    expect((await sql`select assign_mentors() n`)[0].n).toBe(0);
  });
});
