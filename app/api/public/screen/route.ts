import { handler } from "@/lib/action";
import { getScreen } from "@/lib/screen";
import { runDueJobsAfter } from "@/lib/ticks";

export const maxDuration = 60;
// The big screen polls this all day, so it also keeps the background jobs going when no student is active.
export const GET = handler(async () => { const d = await getScreen(); runDueJobsAfter(); return Response.json(d, { headers: { "Cache-Control": "public, max-age=0, s-maxage=2" } }); });
