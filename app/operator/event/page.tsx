import { RefreshOn } from "@/components/live";
import { AnnouncePanel, TimelinePanel } from "@/components/operator";
import { pageActor } from "@/lib/auth";
import { getEventState } from "@/lib/state";
export default async function EventTools() {
  await pageActor("operator");
  const e = JSON.parse(JSON.stringify(await getEventState(`op-${Date.now()}`)));
  return <><RefreshOn types={["event"]} /><h1 className="text-2xl">Announcements and timeline</h1><div className="grid gap-5 lg:grid-cols-2"><AnnouncePanel list={e.announcements} /><TimelinePanel items={e.timeline} /></div></>;
}
