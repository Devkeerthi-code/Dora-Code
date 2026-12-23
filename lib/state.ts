import "server-only";
import { after } from "next/server";
import { closeExpired, finalizeTask } from "./award";
import { asStudent, sql } from "./db";
import { processQueue } from "./grading";
import { publish } from "./realtime";
import { getSite } from "./site";
import type { Answers, Task, User } from "./types";

export type PublicTask = Omit<Task, "queue_order" | "auto_approve" | "finalized_at" | "floor_percent">;
export type PublicTwist = { id: string; task_id: string; title: string; body: string; bonus_points: number; fired_at: string };
export type Announcement = { id: string; body: string; pinned: boolean; created_at: string };
export type TimelineItem = { id: string; title: string; detail: string; starts_at: string; ends_at: string; status_override: "done" | "live" | "upcoming" | null };
export type EventState = {
  now: number; tasks: PublicTask[]; twists: PublicTwist[]; announcements: Announcement[]; timeline: TimelineItem[];
  finale: { feedback_open: boolean; cards_released: boolean; certificates_released: boolean }; checkin_open: boolean; gallery_open: boolean;
};
export type MySubmission = { task_id: string; answers: Answers; version: number; submitted_at: string; status: "submitted" | "graded"; feedback: string; points: number | null };
export type MyBadge = { key: string; name: string; line: string; icon: string; image: string; variant: string; seen: boolean };
export type Ticket = { id: string; task_id: string | null; issue: string; seat: string; status: "waiting" | "claimed" | "resolved" | "cancelled"; tip: string; notes: string; volunteer: string | null; position: number };
export type Me = {
  id: string; name: string; nickname: string; avatar: string; role: User["role"]; is_volunteer: boolean; seat: string; total: number; rank: number | null;
  submissions: MySubmission[]; badges: MyBadge[]; spins: { task_id: string; theme: string }[]; twists_done: string[]; ticket: Ticket | null;
  gave_feedback: boolean; unlocks: ("feedback" | "card" | "certificate")[]; checked_in: boolean;
};

/** Whoever looks first after the timer ends closes the task, so nothing depends on a cron job being on time. */
export async function closeFinishedTasks() {
  const ids = await closeExpired();
  if (!ids.length) return;
  after(async () => { await publish("all", "event"); await processQueue(20_000); for (const id of ids) await finalizeTask(id); });
}
async function load(): Promise<EventState> {
  await closeFinishedTasks();
  const [tasks, twists, announcements, timeline, { settings }] = await Promise.all([
    sql<PublicTask[]>`select id, mission_number, title, story, instructions, checklist, beginner_help, starter_prompt, fields, image, has_theme_wheel, max_points, weights,
      status, released_at, duration_seconds, paused_at, paused_seconds, closed_at from tasks where status in ('live','closed') order by released_at desc`,
    sql<PublicTwist[]>`select w.* from twists w join tasks t on t.id = w.task_id where w.fired_at is not null and t.status in ('live','closed') order by fired_at desc`,
    sql<Announcement[]>`select id, body, pinned, created_at from announcements where cleared_at is null order by pinned desc, created_at desc limit 5`,
    sql<TimelineItem[]>`select id, title, detail, starts_at, ends_at, status_override from timeline_items order by starts_at, title`,
    getSite(),
  ]);
  return { now: Date.now(), tasks, twists, announcements, timeline, finale: settings.finale, checkin_open: settings.checkin.open, gallery_open: settings.gallery.open };
}

const g = globalThis as unknown as { mpEvent?: { v: string; at: number; value: Promise<EventState> } };
/** One database read serves everybody: v is the id of the latest signal, so a new signal always reloads. */
export async function getEventState(v = ""): Promise<EventState> {
  const c = g.mpEvent;
  const fresh = c && Date.now() - c.at < 1000 && (!v || c.v === v);
  if (!fresh) {
    const value = load();
    g.mpEvent = { v, at: Date.now(), value };
    value.catch(() => { g.mpEvent = undefined; });
  }
  return { ...(await g.mpEvent!.value), now: Date.now() };
}

export async function getMe(u: User): Promise<Me> {
  const [r] = await asStudent(u.id, (tx) => tx`select
    (select coalesce(sum(points),0)::int from point_ledger) total,
    (select rank from leaderboard_cache where user_id = ${u.id}) rank,
    (select coalesce(json_agg(json_build_object('task_id',task_id,'answers',answers,'version',version,'submitted_at',submitted_at,'status',status,'feedback',feedback,'points',points)),'[]') from submissions) submissions,
    (select coalesce(json_agg(json_build_object('key',b.key,'name',b.name,'line',b.line,'icon',b.icon,'image',b.image,'variant',ub.variant,'seen',ub.seen) order by b.sort),'[]') from user_badges ub join badges b on b.key=ub.badge_key) badges,
    (select coalesce(json_agg(json_build_object('task_id',task_id,'theme',theme)),'[]') from theme_spins) spins,
    (select coalesce(json_agg(twist_id),'[]') from twist_completions) twists_done,
    (select coalesce(json_agg(step),'[]') from finale_unlocks) unlocks,
    exists(select 1 from feedback_responses) gave_feedback, exists(select 1 from checkins) checked_in,
    (select row_to_json(t) from (select id, task_id, issue, seat, status, tip, notes, claimed_by, created_at from help_tickets
       where status in ('waiting','claimed') or (status = 'resolved' and closed_at > now() - interval '3 minutes') order by created_at desc limit 1) t) ticket`);
  let ticket: Ticket | null = null;
  if (r.ticket) {
    // Queue position and the volunteer's name need other people's rows, so only those two values are read as the server.
    const [q] = await sql`select (select count(*)::int from help_tickets where status='waiting' and created_at <= ${r.ticket.created_at}) position,
      (select name from users where id = ${r.ticket.claimed_by}) volunteer`;
    ticket = { id: r.ticket.id, task_id: r.ticket.task_id, issue: r.ticket.issue, seat: r.ticket.seat, status: r.ticket.status, tip: r.ticket.tip, notes: r.ticket.notes ?? "", ...q } as Ticket;
  }
  return { id: u.id, name: u.name, nickname: u.nickname, avatar: u.avatar, role: u.role, is_volunteer: u.is_volunteer, seat: u.seat,
    total: r.total, rank: r.rank, submissions: r.submissions, badges: r.badges, spins: r.spins, twists_done: r.twists_done, ticket,
    gave_feedback: r.gave_feedback, unlocks: r.unlocks, checked_in: r.checked_in };
}
