import "server-only";
import { randomBytes } from "node:crypto";
import { AiBusyError, aiReady, estimateCost, gradeSubmission, GradeFormatError } from "./ai";
import { applyPoints, inBatches, refreshBoard } from "./award";
import { evaluateBadges } from "./badge-awards";
import { json, recordUnder, sql } from "./db";
import { readImage } from "./files";
import { pageStatus, repoFacts } from "./links";
import { publish } from "./realtime";
import { getSite } from "./site";
import type { Answers, TaskField } from "./types";

const PARALLEL = 5, MAX_TRIES = 4;

export async function enqueue(submissionId: string) {
  // A running job notices the newer version by itself when it finishes.
  await sql`insert into grading_jobs(submission_id) values (${submissionId}) on conflict (submission_id) do update
    set status = case when grading_jobs.status = 'running' then 'running' else 'pending' end, attempts = 0, run_after = now(), error = null, updated_at = now(), action_id = excluded.action_id`;
}

async function gatherEvidence(fields: TaskField[], answers: Answers) {
  const evidence: Record<string, unknown> = {};
  for (const f of fields) {
    const v = answers[f.id];
    if (f.type !== "url" || typeof v !== "string" || !v) continue;
    if (f.link === "github") evidence[f.label] = await repoFacts(v);
    else {
      const status = await pageStatus(v);
      evidence[f.label] = { opened: status !== null && status >= 200 && status < 300, status };
      if (f.link === "live") evidence.live_ok = status === 200;
    }
  }
  return evidence;
}

async function runJob(id: string) {
  const [s] = await sql`select s.id, s.user_id, s.answers, s.version, t.title, t.instructions, t.checklist, t.fields, t.auto_approve, coalesce(p.rubric,'') rubric, coalesce(p.example_answer,'') example_answer,
      (select title || ': ' || body from twists where task_id = t.id and fired_at is not null limit 1) twist, (select theme from theme_spins where task_id = t.id and user_id = s.user_id) theme
    from submissions s join tasks t on t.id = s.task_id left join task_private p on p.task_id = t.id where s.id = ${id}`;
  if (!s) return;
  const fields = s.fields as TaskField[], answers = s.answers as Answers;
  try {
    const evidence = await gatherEvidence(fields, answers);
    if (s.theme) evidence.theme_from_the_wheel = s.theme;
    await sql`update grading_jobs set evidence = ${json(evidence)} where submission_id = ${id}`;
    const { settings } = await getSite();
    if (!settings.toggles.ai_grading || !aiReady()) {
      const error = settings.toggles.ai_grading ? "The AI key is missing, so this needs a person to grade it." : null;
      await sql`update grading_jobs set status = ${error ? "failed" : "done"}, error = ${error}, locked_until = null, updated_at = now() where submission_id = ${id}`;
      await evaluateBadges(s.user_id);
      return await publish("staff", "grading");
    }
    const pictures = await Promise.all(fields.filter((f) => f.type === "image" && answers[f.id]).map(async (f) => {
      const img = await readImage(String(answers[f.id]));
      return img ? [{ label: f.label, mime: img.mime, data: Buffer.from(img.bytes).toString("base64") }] : [];
    }));
    const { grade, model, input, output } = await gradeSubmission({
      task: { title: s.title, instructions: s.instructions, checklist: s.checklist, rubric: s.rubric, example_answer: s.example_answer, twist: s.twist ?? undefined },
      answers: fields.filter((f) => f.type !== "image").map((f) => ({ label: f.label, value: [answers[f.id] ?? ""].flat().join("; ") })),
      images: pictures.flat(), evidence, marker: `=====${randomBytes(9).toString("hex")}=====`,
    });
    await sql`insert into ai_usage(purpose, model, input_tokens, output_tokens, cost_usd, ref) values ('grading', ${model}, ${input}, ${output}, ${estimateCost(model, input, output)}, ${id})`;
    const needsPerson = grade.flags.some((f) => ["injection_attempt", "unsafe_content", "needs_human_look"].includes(f));
    const approve = s.auto_approve && !needsPerson;
    await sql`insert into gradings(submission_id, submission_version, attempt, creativity, checklist, feedback, notes, flags, graded_by, approved_at)
      values (${id}, ${s.version}, ${grade.attempt}, ${grade.creativity}, ${json(grade.checklist)}, ${grade.feedback_for_student}, ${grade.notes_for_operator}, ${grade.flags}, 'ai', ${approve ? sql`now()` : null})
      on conflict (submission_id) do update set attempt = excluded.attempt, creativity = excluded.creativity, checklist = excluded.checklist, feedback = excluded.feedback, notes = excluded.notes, flags = excluded.flags,
        graded_by = 'ai', approved_at = excluded.approved_at, approved_by = null, created_at = now(),
        override_points = case when gradings.submission_version = excluded.submission_version then gradings.override_points end, submission_version = excluded.submission_version
      where not (gradings.graded_by = 'mentor' and gradings.submission_version = excluded.submission_version)`; // a mentor's marks on this version win over the AI
    await sql`update grading_jobs j set status = case when s.version = ${s.version} then 'done' else 'pending' end, attempts = 0, locked_until = null, error = null, updated_at = now()
      from submissions s where s.id = j.submission_id and j.submission_id = ${id}`;
    if (approve) await applyPoints(id); else await evaluateBadges(s.user_id);
  } catch (e) {
    // shortcut: only Gemini's 429 counts as busy; the Claude client already retries its own rate limits.
    if (e instanceof AiBusyError) {
      await sql`update grading_jobs set status = 'pending', attempts = greatest(attempts - 1, 0), locked_until = null, error = 'Waiting: the AI is busy', updated_at = now(),
        run_after = now() + make_interval(secs => ${45 + Math.floor(Math.random() * 30)}) where submission_id = ${id}`;
      await publish("staff", "grading");
      return;
    }
    console.error("grading job failed:", e instanceof Error ? `${e.name}: ${e.message.slice(0, 200)}` : "unknown");
    const message = e instanceof GradeFormatError ? e.message : `Grading problem: ${e instanceof Error ? e.name : "unknown"}`;
    await sql`update grading_jobs set status = case when attempts >= ${MAX_TRIES} then 'failed' else 'pending' end, locked_until = null, error = ${message}, updated_at = now(),
      run_after = now() + make_interval(secs => 10 * power(2, attempts)) where submission_id = ${id}`;
  }
  await publish("staff", "grading");
}

/** Works through the queue until it is empty or time is nearly up. At most 5 jobs run at once across all servers. */
export async function processQueue(budgetMs = 45_000) {
  const stopAt = Date.now() + budgetMs;
  let done = 0;
  while (Date.now() < stopAt) {
    const ids = (await sql`select claim_grading_jobs(${PARALLEL}) id`).map((r) => r.id as string);
    if (!ids.length) break;
    await inBatches(ids, PARALLEL, async (id) => {
      // A job a staff button asked for is recorded under that button, so its Undo takes the new grade back.
      const [j] = await sql`select action_id from grading_jobs where submission_id = ${id}`;
      await recordUnder(j?.action_id, () => runJob(id));
    });
    done += ids.length;
  }
  if (done) await refreshBoard();
  return done;
}
