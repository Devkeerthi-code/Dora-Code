import { handler } from "@/lib/action";
import { requireActor } from "@/lib/auth";
import { getEventState } from "@/lib/state";

export const GET = handler(async (req) => {
  await requireActor("student");
  return Response.json(await getEventState(new URL(req.url).searchParams.get("v")?.slice(0, 40)));
});
