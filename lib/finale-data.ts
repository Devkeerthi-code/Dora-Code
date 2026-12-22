import "server-only";
import { randomBytes } from "node:crypto";
import { sql } from "./db";
import { finaleAccess, funTitle } from "./finale";
import { readImage } from "./files";
import { freshSettings, getSite } from "./site";

export async function accessFor(userId: string) {
  const [s, [r]] = await Promise.all([freshSettings(), sql`select exists(select 1 from feedback_responses where user_id = ${userId}) gave, array(select step from finale_unlocks where user_id = ${userId}) unlocks`]);
  return finaleAccess({ finale: s.finale, feedbackRequired: s.toggles.feedback_required, gaveFeedback: r.gave, unlocks: r.unlocks });
}
export async function shareIdFor(userId: string): Promise<string> {
  await sql`insert into result_cards(user_id, share_id, viewed_at) values (${userId}, ${randomBytes(9).toString("base64url")}, now()) on conflict (user_id) do update set viewed_at = coalesce(result_cards.viewed_at, now())`;
  return (await sql`select share_id from result_cards where user_id = ${userId}`)[0].share_id;
}
export async function certIdFor(userId: string): Promise<{ cert_id: string; issued_at: Date }> {
  await sql`insert into certificates(user_id, cert_id, viewed_at) values (${userId}, ${`DC-${new Date().getFullYear()}-${randomBytes(5).toString("hex").toUpperCase()}`}, now()) on conflict (user_id) do update set viewed_at = coalesce(certificates.viewed_at, now())`;
  return (await sql<{ cert_id: string; issued_at: Date }[]>`select cert_id, issued_at from certificates where user_id = ${userId}`)[0];
}
/** Generated images can't load our own URLs, so pictures are embedded. WebP isn't supported there. */
export async function embed(ref: string): Promise<string | null> {
  const f = await readImage(ref);
  return f && f.mime !== "image/webp" ? `data:${f.mime};base64,${Buffer.from(f.bytes).toString("base64")}` : null;
}
/** Only what may be public: no email, phone or USN ever leaves this function. */
export async function cardByShareId(shareId: string) {
  const [u] = await sql`select u.id, u.name, u.avatar from result_cards c join users u on u.id = c.user_id where c.share_id = ${shareId} and u.active`;
  if (!u || !(await accessFor(u.id)).card) return null;
  const [[p], badges, { settings, content }] = await Promise.all([
    sql`with t as (select u.id, coalesce(sum(l.points),0)::int total from users u left join point_ledger l on l.user_id = u.id where (u.role = 'student' and u.active) or u.id = ${u.id} group by u.id)
      select (select total from t where id = ${u.id}) total, (select count(*)::int from t) count, 1 + (select count(*)::int from t where total > (select total from t where id = ${u.id})) rank,
        array(select distinct k.mission_number from submissions s join tasks k on k.id = s.task_id where s.user_id = ${u.id} and k.mission_number between 1 and 5) missions`,
    sql<{ name: string; icon: string; image: string; variant: string }[]>`select b.name, b.icon, b.image, ub.variant from user_badges ub join badges b on b.key = ub.badge_key where ub.user_id = ${u.id}
      order by (b.key in ('golden-bell','full-pocket','dorayaki-mountain','take-copter')) desc, b.sort desc limit 3`,
    getSite(),
  ]);
  return { userId: u.id as string, name: u.name as string, avatar: u.avatar as string, total: p.total as number, rank: p.rank as number, count: p.count as number, missions: p.missions as number[], badges: [...badges],
    title: funTitle(p.rank, p.count), showRank: settings.toggles.rank_on_card, logos: [content["img.logo_doracode"], content["img.logo_accelerate"]].filter(Boolean), theme: settings.theme };
}
export type CardData = NonNullable<Awaited<ReturnType<typeof cardByShareId>>>;

export async function certById(certId: string) {
  const [c] = await sql`select c.cert_id, c.issued_at, u.id, u.name, u.usn, u.course from certificates c join users u on u.id = c.user_id where c.cert_id = ${certId} and u.active`;
  if (!c || !(await accessFor(c.id)).certificate) return null;
  const [[p], { settings, content }] = await Promise.all([sql`with t as (select user_id, sum(points)::int total from point_ledger l join users u on u.id = l.user_id where u.role = 'student' and u.active group by 1)
    select coalesce((select total from t where user_id = ${c.id}),0) total, 1 + (select count(*)::int from t where total > coalesce((select total from t where user_id = ${c.id}),0)) rank`, getSite()]);
  const s = settings.certificate;
  return { certId: c.cert_id as string, issued: c.issued_at as Date, userId: c.id as string, name: c.name as string, usn: c.usn as string, course: c.course as string, total: p.total as number, excellent: p.total > 0 && p.rank <= s.excellence_top, settings: s,
    date: settings.event.date_label || new Date(c.issued_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }), logos: [content["img.logo_doracode"], content["img.logo_accelerate"]].filter(Boolean) };
}
export type CertData = NonNullable<Awaited<ReturnType<typeof certById>>>;
