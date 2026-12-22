import { Profile } from "@/components/profile";
import { pageActor } from "@/lib/auth";
import { asStudent } from "@/lib/db";

export const metadata = { title: "My profile" };
export default async function Page() {
  const u = await pageActor("student");
  const { history, badges } = await asStudent(u.id, async (tx) => ({
    history: await tx<{ id: number; points: number; reason: string; created_at: Date }[]>`select id::int, points, reason, created_at from point_ledger order by id desc limit 200`,
    badges: await tx<{ key: string; name: string; icon: string; image: string; how: string; variant: string | null }[]>`select b.key, b.name, b.icon, b.image, b.how, ub.variant from badges b left join user_badges ub on ub.badge_key = b.key order by b.sort`,
  }));
  const { name, nickname, usn, phone, course, semester, avatar, email } = u;
  return <Profile email={email} initial={{ name, nickname, usn, phone, course, semester, avatar }} badges={[...badges]} history={history.map((h) => ({ ...h, created_at: h.created_at.toISOString() }))} />;
}
