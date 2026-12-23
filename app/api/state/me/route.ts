import { handler } from "@/lib/action";
import { requireActor } from "@/lib/auth";
import { getMe } from "@/lib/state";
import { runDueJobsAfter } from "@/lib/ticks";

export const maxDuration = 60;

export const GET = handler(async () => { const me = await getMe(await requireActor("student")); runDueJobsAfter(); return Response.json(me); });
