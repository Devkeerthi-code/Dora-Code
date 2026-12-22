import "server-only";
import { evaluateBadges } from "./badge-awards";
import { sql, json } from "./db";
import { publish } from "./realtime";
import { bestBonus, DONE, score, type Components } from "./scoring";
import { similarPairs } from "./similarity";
import type { Task } from "./types";

type Actor = { id: string } | null;
const REASONS: Record<keyof Components, string> = {
  participation: "Sending in your work on time", mission: "Completing the mission", creativity: "Creativity", speed: "Speed bonus",
  floor: "Genuine effort top-up", override: "Adjusted by the organisers",
};

/** Writes a submission's approved score into the ledger. Safe to run again: only differences are added. */
export async function applyPoints(submissionId: string, actor: Actor = null) {
  const [r] = await sql`select s.user_id, s.task_id, g.attempt, g.creativity, g.feedback, g.override_points, g.best_rank, g.graded_by, t.title, t.finalized_at,
      t.max_points, t.weights, t.floor_percent, s.first_submitted_at
    from submissions s join gradings g on g.submission_id = s.id join tasks t on t.id = s.task_id where s.id = ${submissionId} and g.approved_at is not null`;
  if (!r) return;
  let speedRank: number | null = null, validCount = 0;
  if (r.finalized_at) { // speed depends on everybody, so it is settled when the timer ends
    const [q] = await sql`select count(*)::int n, count(*) filter (where (s.first_submitted_at, s.id) < (select first_submitted_at, id from submissions where id = ${submissionId}))::int ahead
      from submissions s join gradings g on g.submission_id = s.id where s.task_id = ${r.task_id} and g.attempt >= ${DONE}`;
    validCount = q.n;
    speedRank = Number(r.attempt) >= DONE ? q.ahead : null;
  }
  const parts = score({ max: r.max_points, weights: r.weights as Task["weights"], floorPercent: r.floor_percent, attempt: Number(r.attempt), creativity: Number(r.creativity), speedRank, validCount, override: r.override_points });
  const targets: Record<string, { points: number; reason: string }> = Object.fromEntries(Object.entries(parts).map(([k, points]) => [k, { points, reason: `${REASONS[k as keyof Components]}: ${r.title}` }]));
  targets.best = { points: r.best_rank ? bestBonus(r.best_rank, r.max_points) : 0, reason: `Best answer bonus: ${r.title}` };
  await sql`select set_points(${r.user_id}, ${r.task_id}, ${json(targets)}, ${actor ? "operator" : r.graded_by === "ai" ? "ai" : "system"}, ${actor?.id ?? null})`;
  await sql`update submissions set status = 'graded', feedback = ${r.feedback},
    points = (select coalesce(sum(points),0) from point_ledger where user_id = ${r.user_id} and task_id = ${r.task_id}) where id = ${submissionId}`;
  await evaluateBadges(r.user_id, { topThreeSpeed: speedRank !== null && speedRank < 3 });
  await publish(r.user_id, "me");
}

export async function inBatches<T>(items: T[], size: number, fn: (t: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}
export async function finalizeTask(taskId: string) {
  await sql`update tasks set finalized_at = now() where id = ${taskId}`;
  const subs = await sql`select g.submission_id id from gradings g join submissions s on s.id = g.submission_id where s.task_id = ${taskId} and g.approved_at is not null order by s.first_submitted_at`;
  await inBatches(subs.map((s) => s.id as string), 5, (id) => applyPoints(id));
  await flagSimilar(taskId);
  await refreshBoard();
}
/** Settles closed tasks, and settles them again when grades were approved after the last time, because each one shifts the speed ranking. */
export async function settleClosed() {
  const rows = await sql`select id from tasks t where status = 'closed' and (finalized_at is null or exists (
    select 1 from gradings g join submissions s on s.id = g.submission_id where s.task_id = t.id and g.approved_at > t.finalized_at))`;
  for (const t of rows) await finalizeTask(t.id);
}
/** Closes tasks whose time is up. Returns their ids; the caller finalises them in the background. */
export async function closeExpired(): Promise<string[]> {
  const rows = await sql`update tasks set status = 'closed', closed_at = now() where status = 'live' and paused_at is null
    and released_at + make_interval(secs => duration_seconds + paused_seconds + 6) < now() returning id`;
  return rows.map((r) => r.id);
}
async function flagSimilar(taskId: string) {
  const rows = await sql`select id, answers from submissions where task_id = ${taskId}`;
  const text = (a: Record<string, unknown>) => Object.values(a).filter((v): v is string => typeof v === "string" && !v.startsWith("file:") && !/^https?:/.test(v)).join(" ");
  const ids = [...new Set(similarPairs(rows.map((r) => ({ id: r.id, text: text(r.answers) }))).flat())];
  if (ids.length) await sql`update gradings set flags = array_append(flags, 'similar_to_another') where submission_id = any(${ids}) and not 'similar_to_another' = any(flags)`;
}

/** Refreshes the cached board, waiting out the 5-second minimum gap once if needed. */
export async function refreshBoard() {
  for (let i = 0; i < 2; i++) {
    const [r] = await sql`select refresh_leaderboard() done`;
    if (r.done) return publish("all", "leaderboard");
    const [s] = await sql`select dirty from leaderboard_state`;
    if (!s.dirty) return publish("all", "leaderboard"); // a page view refreshed it first; everyone else still needs to know
    if (i === 0) await new Promise((ok) => setTimeout(ok, 5200));
  }
}
