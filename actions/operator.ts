"use server";
import { after } from "next/server";
import { z } from "zod";
import { action, audit, laterInAction } from "@/lib/action";
import { applyPoints, finalizeTask, inBatches, refreshBoard, settleClosed } from "@/lib/award";
import { json, outsideAction, sql } from "@/lib/db";
import { Friendly } from "@/lib/errors";
import { enqueue, processQueue } from "@/lib/grading";
import { publish } from "@/lib/realtime";
import { parseCsv } from "@/lib/registrations";
import { settingsSchemas } from "@/lib/settings";
import { forgetSite, freshSettings } from "@/lib/site";
import { syncRegistrations } from "@/lib/sync";
import { taskSchema } from "@/lib/task-schema";
import { remainingMs } from "@/lib/time";
import type { Task, User } from "@/lib/types";

// The compiler treats every function inside an exported action as an action, so schemas with checks live in their own constants.
const id = z.object({ id: z.uuid() });
async function getTask(taskId: string) {
  const [t] = await sql<Task[]>`select * from tasks where id = ${taskId}`;
  if (!t) throw new Friendly("That mission no longer exists.");
  return t;
}
const timing = (t: Task) => ({ status: t.status, duration_seconds: t.duration_seconds, paused_seconds: t.paused_seconds, max_points: t.max_points });
/** Records the change, then tells every screen. */
async function changed(actor: User, what: string, before: Task) {
  const now = await getTask(before.id);
  await audit(actor, what, before.title, timing(before), timing(now));
  await publish("all", "event");
}

export const saveTask = action("operator", taskSchema, async ({ id, twist, rubric, example_answer, duration_minutes, ...d }, actor) => {
  const row = { ...d, duration_seconds: Math.round(duration_minutes * 60), checklist: json(d.checklist), beginner_help: json(d.beginner_help), fields: json(d.fields), weights: json(d.weights) };
  const old = id ? await getTask(id) : null;
  // While a mission is live its timer is changed with the timer buttons, never by saving this form.
  const values = old?.status === "live" ? { ...row, duration_seconds: old.duration_seconds } : row;
  const taskId = await sql.begin(async (tx) => {
    const [t] = id ? await tx`update tasks set ${tx(values)} where id = ${id} returning id` : await tx`insert into tasks ${tx({ ...values, queue_order: 1000 })} returning id`;
    await tx`insert into task_private(task_id, rubric, example_answer) values (${t.id}, ${rubric}, ${example_answer}) on conflict (task_id) do update set rubric = excluded.rubric, example_answer = excluded.example_answer`;
    const [w] = await tx`select id from twists where task_id = ${t.id} limit 1`;
    if (twist.title) { if (w) await tx`update twists set ${tx(twist)} where id = ${w.id}`; else await tx`insert into twists ${tx({ ...twist, task_id: t.id })}`; }
    else if (w) await tx`delete from twists where id = ${w.id} and fired_at is null`;
    return t.id as string;
  });
  await audit(actor, id ? "mission edited" : "mission created", d.title, old && { title: old.title, max_points: old.max_points }, { title: d.title, max_points: d.max_points });
  if (old && ["live", "closed"].includes(old.status)) await publish("all", "event");
  return taskId;
});
export const duplicateTask = action("operator", id, async ({ id }, actor) => {
  const t = await getTask(id);
  const [n] = await sql`insert into tasks(mission_number, title, story, instructions, checklist, beginner_help, starter_prompt, fields, image, has_theme_wheel, max_points, weights, floor_percent, auto_approve, duration_seconds, queue_order)
    select null, title || ' (copy)', story, instructions, checklist, beginner_help, starter_prompt, fields, image, has_theme_wheel, max_points, weights, floor_percent, auto_approve, duration_seconds, 1000 from tasks where id = ${id} returning id`;
  await sql`insert into task_private select ${n.id}, rubric, example_answer from task_private where task_id = ${id}`;
  await sql`insert into twists(task_id, title, body, bonus_points) select ${n.id}, title, body, bonus_points from twists where task_id = ${id}`;
  await audit(actor, "mission duplicated", t.title);
});
export const deleteTask = action("operator", id, async ({ id }, actor) => {
  const t = await getTask(id);
  const [s] = await sql`select count(*)::int n from submissions where task_id = ${id}`;
  if (t.status === "live" || s.n) throw new Friendly("This mission has student work, so it can't be deleted. Retract it instead.");
  await sql`delete from tasks where id = ${id}`;
  await audit(actor, "mission deleted", t.title);
});
export const setQueued = action("operator", z.object({ id: z.uuid(), queued: z.boolean() }), async ({ id, queued }, actor) => {
  const t = await getTask(id);
  if (!["draft", "queued", "retracted"].includes(t.status)) throw new Friendly("Only missions that aren't open can move in or out of the queue.");
  await sql`update tasks set status = ${queued ? "queued" : "draft"} where id = ${id}`;
  await audit(actor, queued ? "mission queued" : "mission moved to drafts", t.title);
});
export const reorderQueue = action("operator", z.object({ ids: z.array(z.uuid()).max(200) }), async ({ ids }, actor) => {
  await sql`update tasks t set queue_order = o.n from unnest(${ids}::uuid[]) with ordinality o(id, n) where t.id = o.id`;
  await audit(actor, "queue reordered");
});
export const releaseTask = action("operator", z.object({ id: z.uuid(), minutes: z.number().min(1, "The timer needs at least 1 minute.").max(600), max_points: z.number().int().min(1).max(10000), fresh: z.boolean() }), async ({ id, minutes, max_points, fresh }, actor) => {
  const t = await getTask(id);
  if (t.status === "live") throw new Friendly("This mission is already live.");
  if (!fresh && !(t.status === "retracted" && t.released_at)) throw new Friendly("There's no earlier timer to continue.");
  // "live" in the where clause makes a double click harmless.
  const [r] = fresh
    ? await sql`update tasks set status = 'live', released_at = now(), duration_seconds = ${Math.round(minutes * 60)}, max_points = ${max_points}, paused_at = null, paused_seconds = 0, closed_at = null, finalized_at = null where id = ${id} and status <> 'live' returning id`
    : await sql`update tasks set status = 'live', max_points = ${max_points}, paused_seconds = paused_seconds + coalesce(extract(epoch from now() - paused_at)::int, 0), paused_at = null, closed_at = null where id = ${id} and status <> 'live' returning id`;
  if (r) await changed(actor, "mission released", t);
});
export const retractTask = action("operator", id, async ({ id }, actor) => {
  const t = await getTask(id);
  const [r] = await sql`update tasks set status = 'retracted', paused_at = coalesce(paused_at, now()) where id = ${id} and status = 'live' returning id`;
  if (!r) throw new Friendly("Only a live mission can be retracted.");
  await changed(actor, "mission retracted", t);
});
const extendInput = z.object({ id: z.uuid(), minutes: z.number().min(-600).max(600).refine((m) => m !== 0, "Type how many minutes to add.") });
export const extendTask = action("operator", extendInput, async ({ id, minutes }, actor) => {
  const t = await getTask(id);
  if (t.status !== "live") throw new Friendly("This mission isn't live.");
  if (remainingMs(t, Date.now()) + minutes * 60_000 < 10_000) throw new Friendly("That would end the mission. Use “Close early” instead.");
  await sql`update tasks set duration_seconds = duration_seconds + ${Math.round(minutes * 60)} where id = ${id} and status = 'live'`;
  await changed(actor, "time changed", t);
});
export const pauseTask = action("operator", z.object({ id: z.uuid(), pause: z.boolean() }), async ({ id, pause }, actor) => {
  const t = await getTask(id);
  const rows = pause ? await sql`update tasks set paused_at = now() where id = ${id} and status = 'live' and paused_at is null returning id`
    : await sql`update tasks set paused_seconds = paused_seconds + extract(epoch from now() - paused_at)::int, paused_at = null where id = ${id} and status = 'live' and paused_at is not null returning id`;
  if (rows.length) await changed(actor, pause ? "timer paused" : "timer resumed", t);
});
export const closeTask = action("operator", id, async ({ id }, actor) => {
  const t = await getTask(id);
  const [r] = await sql`update tasks set status = 'closed', closed_at = now(), paused_at = null where id = ${id} and status = 'live' returning id`;
  if (!r) throw new Friendly("This mission isn't live.");
  await changed(actor, "mission closed early", t);
  // Grading whatever is waiting is ordinary queue work; finishing the mission is what Undo takes back.
  laterInAction(async () => { await outsideAction(() => processQueue(20_000)); await finalizeTask(id); });
});
export const fireTwist = action("operator", id, async ({ id }, actor) => {
  const [w] = await sql`update twists set fired_at = now() from tasks t where twists.id = ${id} and t.id = twists.task_id and t.status = 'live' returning twists.title`;
  if (!w) throw new Friendly("Release the mission first, then fire its twist.");
  await audit(actor, "twist fired", w.title);
  await publish("all", "event");
});

// Reviewing ------------------------------------------------------------------
async function approve(ids: string[], actor: User) {
  // Work the AI never graded gets a generous score by hand, so a problem with the AI can't block the event.
  await sql`insert into gradings(submission_id, submission_version, attempt, creativity, feedback, graded_by) select id, version, 0.8, 0.5, 'Great effort on this mission! Keep building on it, one small step at a time.', 'operator' from submissions where id = any(${ids}) on conflict do nothing`;
  await sql`update grading_jobs set status = 'done', error = null where submission_id = any(${ids}) and status in ('pending','failed')`;
  await sql`update gradings set approved_at = now(), approved_by = ${actor.id} where submission_id = any(${ids})`;
  await inBatches(ids, 5, (s) => applyPoints(s, actor));
}
const done = () => after(async () => { await publish("staff", "grading"); await settleClosed(); await refreshBoard(); });
export const approveGrades = action("operator", z.object({ ids: z.array(z.uuid()).max(500) }), async ({ ids }, actor) => { await approve(ids, actor); await audit(actor, "grades approved", `${ids.length} submissions`); done(); });
export const approveAll = action("operator", id, async ({ id }, actor) => {
  const rows = await sql`select g.submission_id id from gradings g join submissions s on s.id = g.submission_id where s.task_id = ${id} and g.approved_at is null and g.submission_version = s.version`;
  await approve(rows.map((r) => r.id), actor);
  await audit(actor, "all AI grades approved", (await getTask(id)).title, null, { count: rows.length });
  done();
  return rows.length;
});
export const overrideScore = action("operator", z.object({ id: z.uuid(), points: z.number().int().min(0).max(20000).nullable() }), async ({ id, points }, actor) => {
  const [old] = await sql`select g.override_points, s.points, u.email, t.title from submissions s join users u on u.id = s.user_id join tasks t on t.id = s.task_id left join gradings g on g.submission_id = s.id where s.id = ${id}`;
  if (!old) throw new Friendly("That submission no longer exists.");
  if (points !== null || old.override_points !== null) {
    await approve([id], actor);
    await sql`update gradings set override_points = ${points} where submission_id = ${id}`;
    await applyPoints(id, actor);
  }
  await audit(actor, points === null ? "score override removed" : "score overridden", `${old.email}: ${old.title}`, { points: old.points }, { points });
  done();
});
export const regrade = action("operator", z.object({ task_id: z.uuid(), ids: z.array(z.uuid()).max(1000).optional() }), async ({ task_id, ids }, actor) => {
  const rows = ids ?? (await sql`select id from submissions where task_id = ${task_id}`).map((r) => r.id as string);
  await inBatches(rows, 5, enqueue);
  await audit(actor, "sent to AI for grading again", (await getTask(task_id)).title, null, { count: rows.length });
  laterInAction(() => processQueue()); // the new grades are undone together with this button
  return rows.length;
});
export const runQueue = action("operator", z.object({}), async (_, actor) => { await audit(actor, "grading queue run"); laterInAction(async () => { await processQueue(); await outsideAction(settleClosed); }); });
export const pickBest = action("operator", z.object({ task_id: z.uuid(), ids: z.array(z.uuid()).max(3) }), async ({ task_id, ids }, actor) => {
  const t = await getTask(task_id);
  const before = (await sql`select g.submission_id id from gradings g join submissions s on s.id = g.submission_id where s.task_id = ${task_id} and g.best_rank is not null`).map((r) => r.id as string);
  await approve(ids, actor);
  await sql`update gradings set best_rank = array_position(${ids}::uuid[], submission_id) where submission_id = any(${[...before, ...ids]})`;
  await inBatches([...new Set([...before, ...ids])], 5, (s) => applyPoints(s, actor));
  await audit(actor, "best answers picked", t.title, before, ids);
  done();
});

// People and points ------------------------------------------------------------
const awardInput = z.object({ user_id: z.uuid(), points: z.number().int().min(-5000).max(5000).refine((n) => n !== 0, "Type how many Doracakes."), reason: z.string().trim().min(3, "Write a short reason. The student will see it.").max(200) });
export const awardPoints = action("operator", awardInput, async ({ user_id, points, reason }, actor) => {
  const [u] = await sql`select email from users where id = ${user_id}`;
  if (!u) throw new Friendly("That student no longer exists.");
  await sql`insert into point_ledger(user_id, component, points, reason, awarded_by, actor_id) values (${user_id}, 'manual', ${points}, ${reason}, 'operator', ${actor.id})`;
  await audit(actor, "Doracakes adjusted", u.email, null, { points, reason });
  const { evaluateBadges } = await import("@/lib/badge-awards");
  await evaluateBadges(user_id); await publish(user_id, "me"); done();
});
export const awardBadge = action("operator", z.object({ user_id: z.uuid(), key: z.string().max(60), reason: z.string().trim().min(3, "Write a short reason.").max(200) }), async ({ user_id, key, reason }, actor) => {
  const [u] = await sql`select email from users where id = ${user_id}`;
  const [b] = u ? await sql`insert into user_badges(user_id, badge_key, reason, awarded_by) select ${user_id}, key, ${reason}, ${actor.id} from badges where key = ${key} on conflict do nothing returning 1` : [];
  if (!b) throw new Friendly("They already have that badge.");
  await audit(actor, "badge awarded", u.email, null, { badge: key, reason });
  await publish(user_id, "me"); done();
});
const synced = async (actor: User, how: string, r: { added: number; updated: number; skipped: number; total: number }) => { await audit(actor, how, "", null, r); await publish("staff", "people"); return `${r.added} added, ${r.updated} updated${r.skipped ? `, ${r.skipped} rows skipped (no valid email)` : ""}.`; };
export const syncNow = action("operator", z.object({}), async (_, actor) => synced(actor, "registrations synced", await syncRegistrations("sheet")));
export const importCsv = action("operator", z.object({ text: z.string().min(1, "That file is empty.").max(900_000, "That file is too big.") }), async ({ text }, actor) => synced(actor, "registrations imported from CSV", await syncRegistrations("csv", parseCsv(text))));

// Event tools --------------------------------------------------------------------
export const announce = action("operator", z.object({ body: z.string().trim().min(1, "Type a message first.").max(500), pinned: z.boolean() }), async ({ body, pinned }, actor) => {
  await sql`insert into announcements(body, pinned, created_by) values (${body}, ${pinned}, ${actor.id})`;
  await audit(actor, "announcement sent", "", null, { body, pinned }); await publish("all", "event");
});
export const editAnnouncement = action("operator", z.object({ id: z.uuid(), what: z.enum(["pin", "unpin", "clear"]) }), async ({ id, what }, actor) => {
  if (what === "clear") await sql`update announcements set cleared_at = now() where id = ${id}`; else await sql`update announcements set pinned = ${what === "pin"} where id = ${id}`;
  await audit(actor, `announcement ${what}`, id); await publish("all", "event");
});
const timelineInput = z.object({ id: z.uuid().nullable(), title: z.string().trim().min(1, "Give it a title.").max(120), detail: z.string().trim().max(500), starts_at: z.iso.datetime({ message: "Pick a start time." }), ends_at: z.iso.datetime({ message: "Pick an end time." }), status_override: z.enum(["done", "live", "upcoming"]).nullable() }).refine((d) => d.ends_at >= d.starts_at, "It can't end before it starts.");
export const saveTimelineItem = action("operator", timelineInput, async ({ id, ...d }, actor) => {
  if (id) await sql`update timeline_items set ${sql(d)} where id = ${id}`; else await sql`insert into timeline_items ${sql(d)}`;
  await audit(actor, "timeline edited", d.title, null, d); await publish("all", "event");
});
export const deleteTimelineItem = action("operator", id, async ({ id }, actor) => { const [t] = await sql`delete from timeline_items where id = ${id} returning title`; await audit(actor, "timeline item removed", t?.title); await publish("all", "event"); });
export const setEvent = action("operator", z.object({ starts_at: z.iso.datetime().or(z.literal("")), date_label: z.string().trim().max(60) }), async (d, actor) => {
  const { event } = await freshSettings(), next = settingsSchemas.event.parse({ ...event, ...d });
  await sql`insert into site_settings(key, value) values ('event', ${json(next)}) on conflict (key) do update set value = excluded.value, updated_at = now()`;
  await audit(actor, "event details changed", "", event, next); forgetSite(); await publish("all", "site");
});

/** Switches an operator may flip. Each is one key inside a settings group. */
const SWITCHES = { freeze: ["toggles", "freeze_leaderboard"], feedback: ["finale", "feedback_open"], cards: ["finale", "cards_released"], certificates: ["finale", "certificates_released"], checkin: ["checkin", "open"], gallery: ["gallery", "open"], ai: ["toggles", "ai_grading"] } as const;
export const flipSwitch = action("operator", z.object({ name: z.enum(["freeze", "feedback", "cards", "certificates", "checkin", "gallery", "ai"]), on: z.boolean() }), async ({ name, on }, actor) => {
  const [group, key] = SWITCHES[name], all = await freshSettings(), before = all[group] as Record<string, unknown>;
  // Freezing keeps what everyone sees right now; unfreezing shows the real board at once.
  if (name === "freeze" && on) await sql`select refresh_leaderboard(true)`;
  await sql`insert into site_settings(key, value) values (${group}, ${json({ ...before, [key]: on })}) on conflict (key) do update set value = excluded.value, updated_at = now()`;
  if (name === "freeze" && !on) await sql`select refresh_leaderboard(true)`;
  await audit(actor, `${name} ${on ? "on" : "off"}`, "", { [key]: before[key] }, { [key]: on });
  forgetSite(); await publish("all", "site"); await publish("all", "leaderboard"); await publish("staff", "finale");
});
export const unlockStep = action("operator", z.object({ user_id: z.uuid(), step: z.enum(["feedback", "card", "certificate"]), on: z.boolean() }), async ({ user_id, step, on }, actor) => {
  if (on) await sql`insert into finale_unlocks values (${user_id}, ${step}) on conflict do nothing`; else await sql`delete from finale_unlocks where user_id = ${user_id} and step = ${step}`;
  const [u] = await sql`select email from users where id = ${user_id}`;
  await audit(actor, `${step} ${on ? "unlocked" : "locked"} for one student`, u?.email); await publish(user_id, "me"); await publish("staff", "finale");
});
