import { handler } from "@/lib/action";
import { requireActor } from "@/lib/auth";
import { getEventState } from "@/lib/state";
import { runDueJobsAfter } from "@/lib/ticks";

export const maxDuration = 60;

export const GET = handler(async (req) => {
  await requireActor("student");
  const state = await getEventState(new URL(req.url).searchParams.get("v")?.slice(0, 40));
  runDueJobsAfter();
  return Response.json(state);
});
