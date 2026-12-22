"use server";
import { z } from "zod";
import { action, audit } from "@/lib/action";
import { json, sql } from "@/lib/db";
import { Friendly } from "@/lib/errors";
import { hashPassword } from "@/lib/passwords";
import { publish } from "@/lib/realtime";
import { settingsSchemas, type SettingKey } from "@/lib/settings";
import { forgetSite, freshSettings } from "@/lib/site";
import type { User } from "@/lib/types";

const EDITABLE = ["theme", "sections", "toggles", "event", "checkin", "feedback", "certificate"] as const;
export const saveSetting = action("master", z.object({ key: z.enum(EDITABLE), value: z.unknown() }), async ({ key, value }, actor) => {
  const now = await freshSettings(), before = now[key as SettingKey];
  // These two are flipped live by operators, so an editor page left open must not undo them.
  const live = key === "toggles" ? { freeze_leaderboard: now.toggles.freeze_leaderboard } : key === "checkin" ? { open: now.checkin.open } : {};
  const r = settingsSchemas[key].safeParse({ ...Object(value), ...live });
  if (!r.success) throw new Friendly(r.error.issues[0].message);
  await sql`insert into site_settings(key, value) values (${key}, ${json(r.data)}) on conflict (key) do update set value = excluded.value, updated_at = now()`;
  await audit(actor, `${key} changed`, "", before, r.data);
  forgetSite();
  await publish("all", "site");
});

/** The look and the words. Finale switches and other live event state are never rolled back. */
const LOOK = ["theme", "sections", "certificate", "feedback"];
async function snapshot(label: string, actor: User) {
  await sql`insert into site_versions(label, created_by, snapshot) select ${label}, ${actor.id}, jsonb_build_object('settings', (select coalesce(jsonb_object_agg(key, value), '{}') from site_settings where key = any(${LOOK})), 'content', (select coalesce(jsonb_object_agg(key, value), '{}') from content_blocks))`;
}
export const saveVersion = action("master", z.object({ label: z.string().trim().min(1, "Give this version a name.").max(100) }), async ({ label }, actor) => {
  await snapshot(label, actor);
  await audit(actor, "version saved", label);
});
export const restoreVersion = action("master", z.object({ id: z.number().int() }), async ({ id }, actor) => {
  const [v] = await sql`select * from site_versions where id = ${id}`;
  if (!v) throw new Friendly("That version no longer exists.");
  await snapshot(`Before going back to “${v.label}”`.slice(0, 100), actor);
  await sql.begin(async (tx) => {
    await tx`delete from site_settings where key = any(${LOOK})`;
    await tx`delete from content_blocks`;
    await tx`insert into site_settings(key, value) select key, value from jsonb_each(${json(v.snapshot.settings)}) where key = any(${LOOK})`;
    await tx`insert into content_blocks(key, value) select key, value from jsonb_each_text(${json(v.snapshot.content)})`;
  });
  await audit(actor, "version restored", v.label);
  forgetSite();
  await publish("all", "site");
});

async function target(id: string) {
  const [u] = await sql<User[]>`select * from users where id = ${id}`;
  if (!u) throw new Friendly("That person no longer exists.");
  return u;
}
const person = z.object({
  id: z.uuid(), name: z.string().trim().max(80), nickname: z.string().trim().max(24), usn: z.string().trim().toUpperCase().max(20), phone: z.string().trim().max(20), course: z.string().trim().max(80), semester: z.string().trim().max(20),
  email: z.string().trim().toLowerCase().email("Type a full email address."), role: z.enum(["student", "mentor", "operator", "master"]), is_volunteer: z.boolean(), active: z.boolean(), mentor_id: z.uuid().nullable(),
});
export const saveUser = action("master", person, async ({ id, ...d }, actor) => {
  const old = await target(id);
  if (id === actor.id && (d.role !== "master" || !d.active)) throw new Friendly("You can't remove your own master access.");
  if ((await sql`select 1 from users where email = ${d.email} and id <> ${id}`).length) throw new Friendly("Another account already uses that email.");
  if (d.role !== "student") d.mentor_id = null; // only students have a mentor
  else if (d.mentor_id && !(await sql`select 1 from users where id = ${d.mentor_id} and role = 'mentor' and active`).length) throw new Friendly("Pick a mentor whose account is switched on.");
  const edited = [...new Set([...old.edited_fields, ...(["name", "usn", "phone", "course", "semester"] as const).filter((f) => d[f] !== old[f])])];
  await sql`update users set ${sql({ ...d, edited_fields: edited })} where id = ${id}`;
  if (!d.active || d.role !== old.role) await sql`delete from sessions where user_id = ${id}`;
  // A mentor who leaves, or a student with no mentor, gets sorted at once instead of waiting for the next script run.
  if (old.role === "mentor" || d.role === "mentor" || (d.role === "student" && !d.mentor_id)) await sql`select assign_mentors()`;
  const diff = Object.keys(d).filter((k) => d[k as keyof typeof d] !== old[k as keyof User]);
  await audit(actor, "person edited", old.email, Object.fromEntries(diff.map((k) => [k, old[k as keyof User]])), Object.fromEntries(diff.map((k) => [k, d[k as keyof typeof d]])));
  await publish(id, "me");
  await publish("staff", "people");
});
export const resetToDefault = action("master", z.object({ id: z.uuid() }), async ({ id }, actor) => {
  const u = await target(id), starter = process.env.STUDENT_DEFAULT_PASSWORD;
  if (u.role !== "student") throw new Friendly("Operators and masters can't use the starter password. Use “Forgot password?” or run the admin script.");
  if (!starter) throw new Friendly("STUDENT_DEFAULT_PASSWORD isn't set on the server.");
  const hash = await hashPassword(starter);
  await sql.begin(async (tx) => {
    await tx`insert into credentials(user_id, password_hash) values (${id}, ${hash}) on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now()`;
    await tx`update users set must_change_password = true where id = ${id}`;
    await tx`delete from sessions where user_id = ${id}`;
  });
  await audit(actor, "password reset", u.email);
  await publish("staff", "people");
});

const image = z.string().regex(/^(file:[0-9a-f-]{36})?$/);
export const saveBadge = action("master", z.object({ key: z.string().regex(/^[a-z0-9_-]{2,40}$/, "The badge id can use a-z, 0-9 and dashes."), isNew: z.boolean(), name: z.string().trim().min(1, "Give the badge a name.").max(60), line: z.string().trim().max(200), how: z.string().trim().max(200), icon: z.string().regex(/^[a-z]{2,20}$/), image }), async ({ isNew, ...d }, actor) => {
  const [old] = await sql`select key, name, line, how, icon, image from badges where key = ${d.key}`;
  if (isNew && old) throw new Friendly("A badge with that id already exists.");
  if (old) await sql`update badges set ${sql(d)} where key = ${d.key}`;
  else await sql`insert into badges ${sql({ ...d, automatic: false, sort: 100 })}`;
  await audit(actor, old ? "badge edited" : "badge created", d.key, old ?? null, d);
});
export const deleteAsset = action("master", z.object({ id: z.uuid() }), async ({ id }, actor) => {
  const ref = `file:${id}`;
  const [used] = await sql`select 1 from content_blocks where value = ${ref} union all select 1 from site_settings where value::text like ${`%${ref}%`} union all select 1 from tasks where image = ${ref} union all select 1 from badges where image = ${ref} limit 1`;
  if (used) throw new Friendly("This picture is being used on the site. Replace it there first.");
  await sql`delete from files where id = ${id} and kind = 'asset'`;
  await audit(actor, "picture deleted", ref);
});
