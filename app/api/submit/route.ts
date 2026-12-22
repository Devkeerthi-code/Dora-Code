import { after } from "next/server";
import { z } from "zod";
import { handler, parse } from "@/lib/action";
import { checkAnswers } from "@/lib/answers";
import { rateLimit, requireActor } from "@/lib/auth";
import { evaluateBadges } from "@/lib/badge-awards";
import { json, sql } from "@/lib/db";
import { Friendly } from "@/lib/errors";
import { ownsImage } from "@/lib/files";
import { enqueue, processQueue } from "@/lib/grading";
import { publish } from "@/lib/realtime";
import { getSite } from "@/lib/site";
import { canSubmit } from "@/lib/time";
import type { Task } from "@/lib/types";

export const maxDuration = 120;
const schema = z.object({ task_id: z.uuid("Open the mission again, then submit."), answers: z.record(z.string(), z.unknown()) });

export const POST = handler(async (req) => {
  const actor = await requireActor("student");
  const received = Date.now();
  await rateLimit(`submit:${actor.id}`, 10, 60, "You're submitting very fast! Wait a minute, then try again. Your draft is safe.");
  const input = parse(schema, await req.json().catch(() => ({})));
  const [t] = await sql<Task[]>`select * from tasks where id = ${input.task_id}`;
  if (!t || !["live", "closed"].includes(t.status)) throw new Friendly("This mission isn't open right now. Your draft is safe, so keep an eye on the home page.", 409);
  if (!canSubmit(t, received)) throw new Friendly("Time's up for this mission, so we couldn't take this one. Get ready for the next!", 409);
  const checked = checkAnswers(t.fields, input.answers);
  if ("problem" in checked) throw new Friendly(checked.problem);
  for (const ref of checked.images) if (!(await ownsImage(actor.id, ref, "submission"))) throw new Friendly("One of your pictures didn't upload properly. Add it again, then submit.");

  const resubmit = (await getSite()).settings.toggles.allow_resubmission;
  // A release that starts a new timer also starts a new "first submitted" time.
  const [s] = await sql`insert into submissions(task_id, user_id, answers) values (${t.id}, ${actor.id}, ${json(checked.answers)})
    on conflict (task_id, user_id) do update set answers = excluded.answers, version = submissions.version + 1, submitted_at = now(), status = 'submitted',
      first_submitted_at = case when submissions.first_submitted_at < ${t.released_at} then now() else submissions.first_submitted_at end
    where ${resubmit} or submissions.submitted_at < ${t.released_at} returning id`;
  if (!s) throw new Friendly("You've already submitted this mission, and changes are switched off. You're all done!", 409);
  await enqueue(s.id);
  after(async () => {
    await evaluateBadges(actor.id);
    await publish(["staff"], "grading");
    await processQueue();
  });
  return Response.json({ ok: true });
});
