"use server";
import { z } from "zod";
import { action } from "@/lib/action";
import { rateLimit } from "@/lib/auth";
import { evaluateBadges } from "@/lib/badge-awards";
import { checkinCodes } from "@/lib/checkin";
import { json, sql } from "@/lib/db";
import { Friendly } from "@/lib/errors";
import { accessFor } from "@/lib/finale-data";
import type { Question } from "@/lib/settings";
import { publish } from "@/lib/realtime";
import { freshSettings } from "@/lib/site";

function cleanAnswer(q: Question, v: unknown): string | number | string[] | null {
  if (q.type === "rating") return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5 ? v : null;
  if (q.type === "multi") { const list = Array.isArray(v) ? q.options!.filter((o) => v.includes(o)) : []; return list.length ? list : null; }
  const s = typeof v === "string" ? v.trim().slice(0, q.type === "long" ? 4000 : 500) : "";
  return s && (q.type !== "single" || q.options!.includes(s)) ? s : null;
}
export const sendFeedback = action("student", z.object({ answers: z.record(z.string(), z.unknown()) }), async ({ answers }, actor) => {
  if (!(await accessFor(actor.id)).feedback) throw new Friendly("The feedback form isn't open right now, or you've already sent it. Thank you!");
  const clean: Record<string, unknown> = {};
  for (const q of (await freshSettings()).feedback.questions) {
    const a = cleanAnswer(q, answers[q.id]);
    if (a === null && q.required) throw new Friendly(`Please answer: ${q.label}`);
    if (a !== null) clean[q.id] = a;
  }
  await sql`insert into feedback_responses(user_id, answers) values (${actor.id}, ${json(clean)}) on conflict do nothing`;
  await publish(actor.id, "me"); await publish("staff", "finale");
});

export const checkIn = action("student", z.object({ code: z.string().trim().regex(/^\d{4}$/, "Type the 4 digits from the big screen.") }), async ({ code }, actor) => {
  const { checkin } = await freshSettings();
  if (!checkin.open) throw new Friendly("Check-in is closed right now.");
  await rateLimit(`checkin:${actor.id}`, 6, 60, "Too many tries. Wait a minute, then type the newest code.");
  if (!checkinCodes().includes(code)) throw new Friendly("That code doesn't match. It changes every minute, so check the big screen again.");
  const [added] = await sql`insert into checkins(user_id) values (${actor.id}) on conflict do nothing returning 1`;
  if (added && checkin.bonus) await sql`select set_points(${actor.id}, null, ${json({ checkin: { points: checkin.bonus, reason: "Checking in at the event" } })}, 'system', null)`;
  await evaluateBadges(actor.id);
  await publish(actor.id, "me"); await publish("staff", "people");
});

export const vote = action("student", z.object({ submission_id: z.uuid(), on: z.boolean() }), async ({ submission_id, on }, actor) => {
  if (!(await freshSettings()).gallery.open) throw new Friendly("Voting is closed right now.");
  if (!on) { await sql`delete from gallery_votes where voter_id = ${actor.id} and submission_id = ${submission_id}`; return; }
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${"vote" + actor.id}, 0))`; // keeps two quick taps from making a 4th vote
    const [s] = await tx`select s.user_id from submissions s join tasks t on t.id = s.task_id where s.id = ${submission_id} and t.mission_number = 5 and t.status in ('live','closed')`;
    if (!s) throw new Friendly("That app isn't in the gallery any more.");
    if (s.user_id === actor.id) throw new Friendly("Nice try! You can't vote for your own app.");
    const [c] = await tx`select count(*)::int n from gallery_votes where voter_id = ${actor.id} and submission_id <> ${submission_id}`;
    if (c.n >= 3) throw new Friendly("You've used all 3 votes. Take one back to vote for this app.");
    await tx`insert into gallery_votes(voter_id, submission_id) values (${actor.id}, ${submission_id}) on conflict do nothing`;
  });
});
