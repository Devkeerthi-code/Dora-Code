import { Gallery } from "@/components/gallery";
import { Card } from "@/components/ui";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getSite } from "@/lib/site";
import type { TaskField } from "@/lib/types";

export const metadata = { title: "Gadget Gallery" };
export default async function Page() {
  const u = await pageActor("student");
  if (!(await getSite()).settings.gallery.open) return <Card>The Gadget Gallery opens after the last mission.</Card>;
  const rows = await sql`select s.id, s.user_id, s.answers, t.fields, coalesce(nullif(u.nickname,''), split_part(u.name,' ',1)) nickname, exists(select 1 from gallery_votes v where v.submission_id = s.id and v.voter_id = ${u.id}) voted
    from submissions s join tasks t on t.id = s.task_id join users u on u.id = s.user_id left join grading_jobs j on j.submission_id = s.id
    where t.mission_number = 5 and t.status in ('live','closed') and u.active and coalesce((j.evidence->>'live_ok')::boolean, false) order by md5(s.id::text || ${u.id})`;
  return <Gallery apps={rows.map((r) => { const f = r.fields as TaskField[], get = (x?: TaskField) => (x ? String(r.answers[x.id] ?? "") : ""); return { id: r.id, name: r.nickname, mine: r.user_id === u.id, voted: r.voted, url: get(f.find((x) => x.link === "live")), hasShot: !!get(f.find((x) => x.type === "image")) }; })} />;
}
