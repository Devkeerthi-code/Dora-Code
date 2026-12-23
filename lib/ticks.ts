import "server-only";
import { after } from "next/server";
import { closeExpired, refreshBoard, settleClosed } from "./award";
import { sql } from "./db";
import { processQueue } from "./grading";
import { publish } from "./realtime";
import { syncRegistrations } from "./sync";

/** The every-minute work: close missions whose timer ran out, grade what is waiting, refresh the board, tidy old rows. */
export async function gradeTick(budgetMs = 40_000) {
  const closed = await closeExpired();
  if (closed.length) await publish("all", "event");
  const graded = await processQueue(budgetMs);
  await settleClosed(); // also picks up a task whose server stopped between closing and finalising
  await refreshBoard();
  await sql`delete from sessions where expires_at < now()`;
  await sql`delete from rate_limits where window_start < now() - interval '1 day' and key not like 'tick:%'`;
  return { closed: closed.length, graded };
}
/** Pulls new sign-ups from the Google Form. */
export async function syncTick() {
  const r = await syncRegistrations("sheet");
  if (r.added || r.updated) await publish("staff", "people");
  return r;
}

// Vercel's free plan only runs scheduled jobs once a day, so visitors' requests also start these jobs.
// With a hall full of students there is a request every few seconds; each job still runs at most once per period across all servers.
const JOBS = { grade: { every: 60, run: () => gradeTick(25_000) }, sync: { every: 120, run: async () => { if (process.env.REGISTRATION_SHEET_ID) await syncTick(); } } } as const;
const lastTry: Record<keyof typeof JOBS, number> = { grade: 0, sync: 0 };

/** Takes this period's turn for a job, for one server only; false if someone else already has it. */
export async function claim(job: keyof typeof JOBS) {
  const rows = await sql`insert into rate_limits(key, window_start, hits) values (${"tick:" + job}, now(), 1)
    on conflict (key) do update set window_start = now(), hits = rate_limits.hits + 1
    where rate_limits.window_start < now() - make_interval(secs => ${JOBS[job].every - 2}) returning key`;
  return rows.length > 0;
}
/** Runs any job that is due. Never throws: a failed job is logged and tried again next period. */
export async function runDueJobs() {
  for (const job of Object.keys(JOBS) as (keyof typeof JOBS)[]) {
    // Each server checks at most twice a period, so busy pages don't add database work.
    if (Date.now() - lastTry[job] < (JOBS[job].every * 1000) / 2) continue;
    lastTry[job] = Date.now();
    try { if (await claim(job)) await JOBS[job].run(); } catch (e) { console.error(`background ${job} job failed:`, e); }
  }
}
/** For normal requests: the jobs run after the response has been sent, so nobody waits for them. */
export const runDueJobsAfter = () => after(runDueJobs);
