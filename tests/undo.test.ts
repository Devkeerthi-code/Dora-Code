import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { applyPoints, finalizeTask } from "@/lib/award";
import { inAction, recordUnder, sql } from "@/lib/db";
import { enqueue, processQueue } from "@/lib/grading";
import { undoChanges } from "@/lib/undo";

const total = async (u: string) => (await sql`select coalesce(sum(points),0)::int n from point_ledger where user_id = ${u}`)[0].n as number;
const status = async (id: string) => (await sql`select status from tasks where id = ${id}`)[0]?.status as string | undefined;

describe.skipIf(!process.env.TEST_DATABASE_URL)("undo", () => {
  let op: { id: string; email: string; role: string }, ana: string, task: string;
  // Runs work the way a staff action does and returns its undo id.
  const act = async (what: string, fn: () => Promise<unknown>, access = "operator") => (await inAction(access, async () => { await fn(); await sql`insert into audit_log(actor_id, actor_email, action) values (${op.id}, ${op.email}, ${what})`; })).undo!;
  const undo = (id: string, who = op) => inAction("operator", () => undoChanges(id, who));
  beforeAll(async () => {
    if (!/(127\.0\.0\.1|localhost).*test/.test(process.env.DATABASE_URL!)) throw new Error("Tests erase data, so TEST_DATABASE_URL must be a local database with “test” in its name.");
  });
  beforeEach(async () => {
    await sql`truncate users, tasks, badges, sync_runs, site_settings, audit_log, change_log, timeline_items, announcements restart identity cascade`;
    [op] = (await sql`insert into users(email, name, role) values ('op@example.com','Op','operator') returning id, email, role`) as unknown as (typeof op)[];
    [{ id: ana }] = await sql`insert into users(email, name) values ('ana@example.com','Ana') returning id`;
    [{ id: task }] = await sql`insert into tasks(title, status, max_points) values ('Mission','draft',100) returning id`;
  });
  afterAll(() => sql.end());

  it("puts a released mission back, and can redo it", async () => {
    const id = await act("mission released", () => sql`update tasks set status = 'live', released_at = now() where id = ${task}`);
    await undo(id);
    expect(await status(task)).toBe("draft");
    const [u] = await sql`select action_id, action from audit_log where action = 'undone: mission released'`;
    expect((await sql`select undone_by from audit_log where action_id = ${id}`)[0].undone_by).not.toBeNull();
    await expect(undo(id)).rejects.toThrow(/already been undone/);
    await undo(u.action_id); // undo the undo
    expect(await status(task)).toBe("live");
    expect((await sql`select undone_by from audit_log where action_id = ${id}`)[0].undone_by).toBeNull();
  });
  it("brings back deleted rows with their children", async () => {
    await sql`insert into task_private(task_id, rubric) values (${task}, 'secret rubric')`;
    await sql`insert into twists(task_id, title, body, bonus_points) values (${task}, 'Twist', 'b', 5)`;
    const id = await act("mission deleted", () => sql`delete from tasks where id = ${task}`);
    expect(await status(task)).toBeUndefined();
    await undo(id);
    expect(await status(task)).toBe("draft");
    expect((await sql`select rubric from task_private where task_id = ${task}`)[0].rubric).toBe("secret rubric");
    expect((await sql`select count(*)::int n from twists where task_id = ${task}`)[0].n).toBe(1);
  });
  it("takes back Doracakes and approvals", async () => {
    const give = await act("Doracakes adjusted", () => sql`insert into point_ledger(user_id, component, points, reason, awarded_by) values (${ana}, 'manual', 30, 'helping', 'operator')`);
    expect(await total(ana)).toBe(30);
    await sql`update tasks set status = 'live', released_at = now() where id = ${task}`;
    const [s] = await sql`insert into submissions(task_id, user_id, answers) values (${task}, ${ana}, '{}') returning id`;
    await sql`insert into gradings(submission_id, submission_version, attempt, creativity) values (${s.id}, 1, 1, 1)`;
    const approve = await act("grades approved", async () => { await sql`update gradings set approved_at = now() where submission_id = ${s.id}`; await applyPoints(s.id, op); });
    expect(await total(ana)).toBe(30 + 85);
    await undo(approve);
    expect(await total(ana)).toBe(30);
    expect((await sql`select approved_at from gradings where submission_id = ${s.id}`)[0].approved_at).toBeNull();
    await undo(give);
    expect(await total(ana)).toBe(0);
  });
  it("refuses, changing nothing, when the same thing changed again since", async () => {
    const first = await act("timeline edited", () => sql`insert into timeline_items(title, starts_at, ends_at) values ('Lunch', now(), now())`);
    await act("timeline edited", () => sql`update timeline_items set title = 'Long lunch'`);
    await expect(undo(first)).rejects.toThrow(/the timeline changed again since/);
    expect((await sql`select title from timeline_items`)[0].title).toBe("Long lunch");
  });
  it("won't delete student work, and keeps master changes for the master", async () => {
    const made = await act("mission created", () => sql`insert into tasks(title, status) values ('New', 'live')`);
    const [t] = await sql`select id from tasks where title = 'New'`;
    await sql`insert into submissions(task_id, user_id, answers) values (${t.id}, ${ana}, '{}')`;
    await expect(undo(made)).rejects.toThrow(/delete their work/);
    const master = await act("setting saved", () => sql`insert into site_settings(key, value) values ('theme', '{}')`, "master");
    await expect(undo(master)).rejects.toThrow(/Only the master/);
    await undo(master, { ...op, role: "master" });
    expect(await sql`select 1 from site_settings where key = 'theme'`).toHaveLength(0);
  });
  it("takes back what a button's background work did: a re-grade, and closing a mission", async () => {
    await sql`update tasks set status = 'live', released_at = now() where id = ${task}`;
    const [s] = await sql`insert into submissions(task_id, user_id, answers) values (${task}, ${ana}, '{}') returning id`;
    await sql`insert into gradings(submission_id, submission_version, attempt, creativity, feedback, approved_at) values (${s.id}, 1, 1, 1, 'First grade', now())`;
    await sql`insert into grading_jobs(submission_id, status) values (${s.id}, 'done')`;
    const regrade = await act("sent to AI for grading again", () => enqueue(s.id));
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("GEMINI_API_KEY", "test-key");
    const grade = { attempt: 0.2, creativity: 0, checklist: [], feedback_for_student: "AI grade", notes_for_operator: "", flags: [] };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(grade) }] }, finishReason: "STOP" }] })));
    try { await processQueue(10_000); } finally { vi.unstubAllEnvs(); vi.unstubAllGlobals(); } // runs later, like the real button
    expect((await sql`select feedback from gradings where submission_id = ${s.id}`)[0].feedback).toBe("AI grade");
    await undo(regrade);
    expect((await sql`select feedback, approved_at is not null approved from gradings where submission_id = ${s.id}`)[0]).toEqual({ feedback: "First grade", approved: true });
    expect((await sql`select status from grading_jobs where submission_id = ${s.id}`)[0].status).toBe("done");

    const close = await act("mission closed early", () => sql`update tasks set status = 'closed', closed_at = now() where id = ${task}`);
    await recordUnder(close, () => finalizeTask(task)); // the part that runs after the button returns
    await undo(close);
    expect((await sql`select status, finalized_at from tasks where id = ${task}`)[0]).toEqual({ status: "live", finalized_at: null });
  }, 20_000);
  it("records nothing for actions that change nothing, and nothing outside staff actions", async () => {
    expect((await inAction("operator", async () => sql`select 1`)).undo).toBeUndefined();
    await sql`update tasks set title = 'x'`;
    expect((await sql`select count(*)::int n from change_log`)[0].n).toBe(0);
  });
});
