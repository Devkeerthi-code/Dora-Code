import { handler } from "@/lib/action";
import { closeExpired, refreshBoard, settleClosed } from "@/lib/award";
import { isCron } from "@/lib/cron";
import { sql } from "@/lib/db";
import { processQueue } from "@/lib/grading";
import { publish } from "@/lib/realtime";

export const maxDuration = 120;
export const GET = handler(async (req) => {
  if (!isCron(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  const closed = await closeExpired();
  if (closed.length) await publish("all", "event");
  const graded = await processQueue(40_000);
  // Also picks up a task whose server stopped between closing and finalising.
  await settleClosed();
  await refreshBoard();
  await sql`delete from sessions where expires_at < now()`;
  await sql`delete from rate_limits where window_start < now() - interval '1 day'`;
  return Response.json({ closed: closed.length, graded });
});
