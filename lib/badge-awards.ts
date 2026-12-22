import "server-only";
import { earnedBadges, type BadgeFacts } from "./badges";
import { sql } from "./db";
import { publish } from "./realtime";
import { BEST } from "./scoring";
import { getSite } from "./site";

async function facts(userId: string): Promise<BadgeFacts> {
  const start = (await getSite()).settings.event.starts_at;
  const [r] = await sql`with subs as (select s.*, t.mission_number m from submissions s join tasks t on t.id = s.task_id where s.user_id = ${userId})
    select u.profile_completed "setupDone", ${start ? sql`coalesce(u.profile_completed_at < ${start}::timestamptz, false)` : sql`false`} "setupBeforeStart",
      array(select m from subs where m is not null) submitted,
      array(select t.mission_number from twist_completions c join twists w on w.id=c.twist_id join tasks t on t.id=w.task_id where c.user_id=u.id and t.mission_number is not null) "twistsDone",
      array(select t.mission_number from theme_spins p join tasks t on t.id=p.task_id where p.user_id=u.id and t.mission_number is not null) "themesDrawn",
      exists(select 1 from subs join grading_jobs j on j.submission_id=subs.id where m=5 and (j.evidence->>'live_ok')::boolean) "liveUrlOk",
      (select min(g.best_rank) from subs join gradings g on g.submission_id=subs.id) "bestRank",
      (select coalesce(sum(points),0)::int from point_ledger where user_id=u.id) total,
      exists(select 1 from subs where exists(select 1 from help_tickets h where h.user_id=u.id and h.task_id=subs.task_id and h.created_at < subs.submitted_at)
        or exists(select 1 from helper_messages h where h.user_id=u.id and h.task_id=subs.task_id and h.role='user' and h.created_at < subs.submitted_at)) "helpedThenSubmitted",
      (select count(distinct h.task_id)::int from helper_messages h join tasks t on t.id=h.task_id where h.user_id=u.id and h.role='user' and t.mission_number is not null) "helperMissions"
    from users u where u.id = ${userId}`;
  return { ...r, topThreeSpeed: false } as BadgeFacts;
}

/** Gives any automatic badge the student now deserves. Badges are never taken away. */
export async function evaluateBadges(userId: string, extra: Partial<BadgeFacts> = {}) {
  const f = { ...(await facts(userId)), ...extra };
  const keys = earnedBadges(f);
  if (!keys.length) return;
  const added = await sql`insert into user_badges(user_id, badge_key, variant, reason)
    select ${userId}, key, case when key = 'golden-bell' then ${f.bestRank ? BEST[f.bestRank].variant : ""} else '' end, how from badges where automatic and key = any(${keys})
    on conflict (user_id, badge_key) do update set variant = excluded.variant where excluded.badge_key = 'golden-bell' and user_badges.variant <> excluded.variant
    returning badge_key`;
  if (added.length) await publish(userId, "me");
}
