"use server";
import { z } from "zod";
import { action } from "@/lib/action";
import { rateLimit } from "@/lib/auth";
import { evaluateBadges } from "@/lib/badge-awards";
import { json, sql } from "@/lib/db";
import { Friendly } from "@/lib/errors";
import { publish } from "@/lib/realtime";
import { canSubmit } from "@/lib/time";
import type { Task } from "@/lib/types";
import { ISSUES, SPIN_THEMES } from "@/lib/wheel";

async function openTask(id: string) {
  const [t] = await sql<Task[]>`select * from tasks where id = ${id}`;
  if (!t || !canSubmit(t, Date.now())) throw new Friendly("This mission isn't open right now.");
  return t;
}
export const spinTheme = action("student", z.object({ task_id: z.uuid() }), async ({ task_id }, actor) => {
  if (!(await openTask(task_id)).has_theme_wheel) throw new Friendly("This mission has no wheel.");
  const theme = SPIN_THEMES[Math.floor(Math.random() * SPIN_THEMES.length)];
  // One spin each: a second tap returns the theme they already have.
  await sql`insert into theme_spins(task_id, user_id, theme) values (${task_id}, ${actor.id}, ${theme}) on conflict do nothing`;
  const [r] = await sql`select theme from theme_spins where task_id = ${task_id} and user_id = ${actor.id}`;
  return r.theme as string;
});

export const completeTwist = action("student", z.object({ twist_id: z.uuid(), note: z.string().trim().min(10, "Tell us in a sentence what you did to fix it.").max(1000) }), async ({ twist_id, note }, actor) => {
  const [w] = await sql`select * from twists where id = ${twist_id} and fired_at is not null`;
  if (!w) throw new Friendly("This twist isn't active.");
  const task = await openTask(w.task_id);
  const [added] = await sql`insert into twist_completions(twist_id, user_id, note) values (${twist_id}, ${actor.id}, ${note}) on conflict do nothing returning 1`;
  if (added && w.bonus_points)
    await sql`select set_points(${actor.id}, ${w.task_id}, ${json({ twist: { points: w.bonus_points, reason: `Gadget Malfunction fixed: ${task.title}` } })}, 'system', null)`;
  await evaluateBadges(actor.id);
  await publish(actor.id, "me");
});

/** Everybody in the queue moves up when it changes. */
async function queueMoved(extra: string[] = []) {
  const waiting = await sql`select user_id from help_tickets where status = 'waiting'`;
  await publish("staff", "help");
  await publish([...new Set([...extra, ...waiting.map((w) => w.user_id as string)])], "me");
}
export const callVolunteer = action("student", z.object({ task_id: z.uuid().nullable(), issue: z.enum(ISSUES), seat: z.string().trim().min(1, "Type your seat or table number so we can find you.").max(30) }), async (d, actor) => {
  await rateLimit(`stuck:${actor.id}`, 5, 300, "A volunteer already knows about you. Hang on, they're coming!");
  const [t] = await sql`insert into help_tickets(user_id, task_id, issue, seat) values (${actor.id}, ${d.task_id}, ${d.issue}, ${d.seat}) on conflict do nothing returning id`;
  if (!t) throw new Friendly("You're already in the queue. A volunteer is coming!");
  await sql`update users set seat = ${d.seat} where id = ${actor.id}`;
  await queueMoved([actor.id]);
});
export const cancelTicket = action("student", z.object({}), async (_, actor) => {
  await sql`update help_tickets set status = 'cancelled', closed_at = now() where user_id = ${actor.id} and status in ('waiting','claimed')`;
  await queueMoved([actor.id]);
});
export const handleTicket = action("staff", z.object({ id: z.uuid(), what: z.enum(["claim", "resolve", "tip", "note"]), tip: z.string().trim().max(300).optional(), note: z.string().trim().max(1000, "Keep notes under 1000 characters.").optional() }), async ({ id, what, tip, note }, actor) => {
  if (what === "note") {
    // Only the person who said "I'm on it" writes the notes.
    const [t] = await sql`update help_tickets set notes = ${note ?? ""} where id = ${id} and status = 'claimed' and claimed_by = ${actor.id} returning user_id`;
    if (!t) throw new Friendly("Only the person helping this student can write notes, while the request is open.");
    return void await queueMoved([t.user_id]);
  }
  const rows = what === "claim" ? await sql`update help_tickets set status = 'claimed', claimed_by = ${actor.id}, claimed_at = now() where id = ${id} and status = 'waiting' returning user_id`
    : what === "resolve" ? await sql`update help_tickets set status = 'resolved', closed_at = now(), claimed_by = coalesce(claimed_by, ${actor.id}) where id = ${id} and status in ('waiting','claimed') returning user_id`
    : await sql`update help_tickets set tip = ${tip || ""} where id = ${id} and status in ('waiting','claimed') returning user_id`;
  if (!rows.length) throw new Friendly("Someone else already picked this one up.");
  await queueMoved([rows[0].user_id]);
});
export const markBadgesSeen = action("student", z.object({ keys: z.array(z.string().max(60)).max(50) }), async ({ keys }, actor) => {
  await sql`update user_badges set seen = true where user_id = ${actor.id} and badge_key = any(${keys})`;
});
