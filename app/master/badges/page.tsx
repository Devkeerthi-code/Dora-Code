import { BadgesEditor } from "@/components/master";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
export default async function Page() {
  await pageActor("master");
  return <><h1 className="text-2xl">Badges</h1><BadgesEditor badges={[...(await sql<Parameters<typeof BadgesEditor>[0]["badges"]>`select key, name, line, how, icon, image, automatic from badges order by sort, name`)]} /></>;
}
