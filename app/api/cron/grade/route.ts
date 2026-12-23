import { handler } from "@/lib/action";
import { isCron } from "@/lib/cron";
import { gradeTick } from "@/lib/ticks";

export const maxDuration = 120;
export const GET = handler(async (req) => {
  if (!isCron(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  return Response.json(await gradeTick());
});
