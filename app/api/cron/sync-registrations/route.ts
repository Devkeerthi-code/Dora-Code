import { handler } from "@/lib/action";
import { isCron } from "@/lib/cron";
import { publish } from "@/lib/realtime";
import { syncRegistrations } from "@/lib/sync";

export const maxDuration = 60;
export const GET = handler(async (req) => {
  if (!isCron(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  const r = await syncRegistrations("sheet");
  if (r.added || r.updated) await publish("staff", "people");
  return Response.json(r);
});
