import { Versions } from "@/components/master";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
export default async function Page() {
  await pageActor("master");
  const list = await sql`select v.id::int, v.label, u.name who, v.created_at from site_versions v left join users u on u.id = v.created_by order by v.id desc limit 100`;
  return <><h1 className="text-2xl">Versions of the look and words</h1><Versions list={list.map((v) => ({ id: v.id, label: v.label, who: v.who, created_at: v.created_at.toISOString() }))} /></>;
}
