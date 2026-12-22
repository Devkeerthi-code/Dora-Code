import "server-only";
import { checkinCodes } from "./checkin";
import { sql } from "./db";
import { getBoard } from "./leaderboard";
import { getSite } from "./site";
import { getEventState } from "./state";

/** Everything the hall's big screen shows. It is public, so only nicknames, points and counts. */
export async function getScreen(v = "") {
  const [e, { settings }] = await Promise.all([getEventState(v), getSite()]);
  const live = e.tasks.filter((t) => t.status === "live").map((t) => ({ id: t.id, title: t.title, status: t.status, released_at: t.released_at, duration_seconds: t.duration_seconds, paused_at: t.paused_at, paused_seconds: t.paused_seconds, max_points: t.max_points }));
  const [[n], board] = await Promise.all([sql`select (select count(*)::int from submissions where task_id = ${live[0]?.id ?? null}) submitted, (select count(*)::int from users where role='student' and active) students, (select count(*)::int from help_tickets where status='waiting') stuck`, settings.toggles.leaderboard_visible ? getBoard() : []]);
  return { now: Date.now(), task: live[0] ?? null, submitted: n.submitted as number, students: n.students as number, stuck: n.stuck as number, announcement: e.announcements[0]?.body ?? null, twist: e.twists.find((w) => w.task_id === live[0]?.id)?.title ?? null,
    code: settings.checkin.open ? checkinCodes()[0] ?? null : null, frozen: settings.toggles.freeze_leaderboard, top: board.filter((r) => r.points > 0).slice(0, 10).map((r) => ({ rank: r.rank, points: r.points, name: r.nickname, avatar: r.avatar })) };
}
export type ScreenData = Awaited<ReturnType<typeof getScreen>>;
