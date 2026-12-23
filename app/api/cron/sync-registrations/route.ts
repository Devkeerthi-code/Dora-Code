import { handler } from "@/lib/action";
import { isCron } from "@/lib/cron";
import { syncTick } from "@/lib/ticks";

export const maxDuration = 60;
export const GET = handler(async (req) => {
  if (!isCron(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  return Response.json(await syncTick());
});
