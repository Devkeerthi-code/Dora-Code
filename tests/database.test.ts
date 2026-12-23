import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { applyPoints, settleClosed } from "@/lib/award";
import { processQueue } from "@/lib/grading";
import { asStudent, sql } from "@/lib/db";
import { verifyPassword } from "@/lib/passwords";
import { syncRegistrations } from "@/lib/sync";

const HEAD = ["Timestamp", "Email Address", "Name", "Email", "USN", "Contact Number", "Which course are you studying", "Semester", "If you have a project to finish, what agent do you use to make it"];
const reg = (email: string, name: string) => ["10/01/2027 09:00:00", email, name, email, "1XX25CS001", "9000000001", "CSE", "1", "None"];
const total = async (u: string) => (await sql`select coalesce(sum(points),0)::int n from point_ledger where user_id = ${u}`)[0].n as number;

describe.skipIf(!process.env.TEST_DATABASE_URL)("database", () => {
  let ana: string, ben: string, task: string;
  beforeAll(async () => {
    if (!/(127\.0\.0\.1|localhost).*test/.test(process.env.DATABASE_URL!)) throw new Error("Tests erase data, so TEST_DATABASE_URL must be a local database with “test” in its name.");
  });
  beforeEach(async () => {
    await sql`truncate users, tasks, badges, sync_runs, site_settings, audit_log restart identity cascade`;
    [ana, ben] = (await sql`insert into users(email, name) values ('ana@example.com','Ana'), ('ben@example.com','Ben') returning id`).map((r) => r.id);
    [{ id: task }] = await sql`insert into tasks(title, status, max_points, released_at) values ('Test mission','live',200, now() - interval '1 minute') returning id`;
  });
  afterAll(() => sql.end());

  it("a background job runs once per period, however many servers ask at the same moment", async () => {
    const { claim } = await import("@/lib/ticks");
    await sql`delete from rate_limits where key like 'tick:%'`;
    const first = await Promise.all(Array.from({ length: 8 }, () => claim("grade")));
    expect(first.filter(Boolean)).toHaveLength(1);
    expect(await claim("grade")).toBe(false); // still the same minute
    expect(await claim("sync")).toBe(true); // jobs keep their own turns
    await sql`update rate_limits set window_start = now() - interval '2 minutes' where key = 'tick:grade'`;
    expect(await claim("grade")).toBe(true); // next minute
  });

  const submit = async (user: string, attempt: number, secondsAgo: number, approved = true) => {
    const [s] = await sql`insert into submissions(task_id, user_id, answers, first_submitted_at) values (${task}, ${user}, '{"a":"private work"}', now() - make_interval(secs => ${secondsAgo})) returning id`;
    await sql`insert into gradings(submission_id, submission_version, attempt, creativity, notes, approved_at) values (${s.id}, 1, ${attempt}, 0.5, 'staff only', ${approved ? sql`now()` : null})`;
    return s.id as string;
  };

  it("shows a student only their own rows", async () => {
    await submit(ana, 0.9, 50); await submit(ben, 0.9, 40);
    await sql`insert into point_ledger(user_id, component, points, reason, awarded_by) values (${ben}, 'manual', 50, 'x', 'system')`;
    const seen = await asStudent(ana, async (tx) => ({ subs: await tx`select user_id from submissions`, users: await tx`select id from users`, ledger: await tx`select 1 from point_ledger` }));
    expect(seen.subs.map((r) => r.user_id)).toEqual([ana]);
    expect(seen.users.map((r) => r.id)).toEqual([ana]);
    expect(seen.ledger).toHaveLength(0);
  });
  it("hides retracted and unreleased missions, and their submissions", async () => {
    await submit(ana, 0.9, 50);
    for (const status of ["retracted", "draft", "queued"]) {
      await sql`update tasks set status = ${status}`;
      expect(await asStudent(ana, (tx) => tx`select id from tasks union all select id from submissions`)).toHaveLength(0);
    }
  });
  it("keeps staff data and every write away from students", async () => {
    for (const table of ["credentials", "sessions", "password_resets", "gradings", "grading_jobs", "task_private", "audit_log", "site_settings", "files", "ai_usage"])
      await expect(asStudent(ana, (tx) => tx`select * from ${tx(table)}`), table).rejects.toThrow(/permission denied/);
    await expect(asStudent(ana, (tx) => tx`insert into point_ledger(user_id, component, points, reason, awarded_by) values (${ana}, 'manual', 999, 'x', 'system')`)).rejects.toThrow(/permission denied/);
    await expect(asStudent(ana, (tx) => tx`update users set role = 'master'`)).rejects.toThrow(/permission denied/);
  });
  it("has row level security on every table", async () => {
    expect(await sql`select relname from pg_class where relkind = 'r' and relnamespace = current_schema()::regnamespace and not relrowsecurity`).toHaveLength(0);
  });

  it("syncs the sheet again without duplicates or password resets", async () => {
    const rows = [HEAD, reg("Cara@Example.com", "Cara"), reg("dan@example.com", "Dan")];
    expect(await syncRegistrations("csv", rows)).toMatchObject({ added: 2, updated: 0 });
    const [c] = await sql`select u.id, u.must_change_password, k.password_hash from users u join credentials k on k.user_id = u.id where email = 'cara@example.com'`;
    expect(c.must_change_password).toBe(true);
    expect(await verifyPassword("starter-for-tests", c.password_hash)).toBe(true);
    await sql`update credentials set password_hash = 'chosen' where user_id = ${c.id}`;
    await sql`update users set must_change_password = false, name = 'Cara C', edited_fields = '{name}' where id = ${c.id}`;
    expect(await syncRegistrations("csv", rows)).toMatchObject({ added: 0, updated: 0 });
    const [again] = await sql`select u.name, u.must_change_password, k.password_hash from users u join credentials k on k.user_id = u.id where u.id = ${c.id}`;
    expect(again).toEqual({ name: "Cara C", must_change_password: false, password_hash: "chosen" });
    expect((await sql`select 1 from users where email = 'cara@example.com'`)).toHaveLength(1);
  });

  it("never pays twice, and keeps the history", async () => {
    const s = await submit(ana, 1, 50);
    await Promise.all([applyPoints(s), applyPoints(s), applyPoints(s)]);
    expect(await total(ana)).toBe(155); // 40 + 100 + 15, before speed
    await sql`update gradings set override_points = 90 where submission_id = ${s}`;
    await applyPoints(s, { id: ben });
    expect(await total(ana)).toBe(90);
    expect((await sql`select 1 from point_ledger where user_id = ${ana}`).length).toBeGreaterThan(3);
  });
  it("settles speed at the end, and again after a late grade", async () => {
    const first = await submit(ana, 1, 50), second = await submit(ben, 1, 40, false);
    await applyPoints(first);
    await sql`update tasks set status = 'closed'`;
    await sql`update leaderboard_state set refreshed_at = '-infinity'`;
    await settleClosed();
    expect(await total(ana)).toBe(185); // fastest of the graded ones: the full 30
    expect(await total(ben)).toBe(0);
    await sql`update gradings set approved_at = now() where submission_id = ${second}`;
    await applyPoints(second);
    await sql`update leaderboard_state set refreshed_at = '-infinity'`;
    await settleClosed();
    expect([await total(ana), await total(ben)]).toEqual([185, 155]);
  });
  it("hands out at most five grading jobs", async () => {
    await sql`insert into users(email) select 'p' || n || '@example.com' from generate_series(1, 12) n`;
    const subs = await sql`insert into submissions(task_id, user_id, answers) select ${task}, id, '{}' from users returning id`;
    await sql`insert into grading_jobs(submission_id) select unnest(${subs.map((s) => s.id)}::uuid[])`;
    const got = await Promise.all([1, 2, 3].map(() => sql`select claim_grading_jobs(5) id`));
    expect(got.flat()).toHaveLength(5);
  });
  it("waits when the AI is busy, without using up a try", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("GEMINI_API_KEY", "test-key");
    const calls = vi.fn(async () => new Response("{}", { status: 429 }));
    vi.stubGlobal("fetch", calls);
    try {
      const [s] = await sql`insert into submissions(task_id, user_id, answers) values (${task}, ${ana}, '{}') returning id`;
      await sql`insert into grading_jobs(submission_id, attempts) values (${s.id}, 2)`;
      await processQueue(5_000);
      const [j] = await sql`select status, attempts, run_after > now() + interval '30 seconds' later from grading_jobs where submission_id = ${s.id}`;
      expect(j).toEqual({ status: "pending", attempts: 2, later: true });
      expect(calls).toHaveBeenCalledTimes(2); // the first answer, then one retry
    } finally { vi.unstubAllEnvs(); vi.unstubAllGlobals(); }
  }, 20_000);
  it("limits repeated tries", async () => {
    const tries = [];
    for (let i = 0; i < 7; i++) tries.push((await sql`select hit_rate_limit(${`t:${ana}`}, 5, 60) ok`)[0].ok);
    expect(tries).toEqual([true, true, true, true, true, false, false]);
  });
});
