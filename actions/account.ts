"use server";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit, explain, parse, type Result, action } from "@/lib/action";
import { clientIp, createSession, destroyOtherSessions, destroySession, rateLimit, sha } from "@/lib/auth";
import { evaluateBadges } from "@/lib/badge-awards";
import { sql } from "@/lib/db";
import { Friendly } from "@/lib/errors";
import { ownsImage } from "@/lib/files";
import { sendResetMail } from "@/lib/mail";
import { hashPassword, verifyPassword } from "@/lib/passwords";
import { publish } from "@/lib/realtime";
import type { User } from "@/lib/types";

const password = z.string().min(8, "Your password needs at least 8 characters.").max(200);
const details = {
  name: z.string().trim().min(2, "Type your full name. It goes on your certificate.").max(80),
  nickname: z.string().trim().max(24, "Keep your nickname under 24 letters.").default(""),
  usn: z.string().trim().toUpperCase().max(20), phone: z.string().trim().max(20).regex(/^[+\d\s-]*$/, "Your phone number should only have digits."),
  course: z.string().trim().min(1, "Pick your course.").max(80), semester: z.string().trim().min(1, "Pick your semester.").max(20),
  avatar: z.string().regex(/^(gadget:[a-z]{2,20}|file:[0-9a-f-]{36})$/, "Pick an avatar."),
};
type Details = z.output<z.ZodObject<typeof details>>;
const EDITABLE = ["name", "usn", "phone", "course", "semester"] as const;

function refuseDefault(p: string) {
  if (p.toLowerCase() === (process.env.STUDENT_DEFAULT_PASSWORD ?? "").toLowerCase()) throw new Friendly("Pick a new password. The starter one is known to everybody.");
}
async function saveDetails(actor: User, d: Details) {
  if (d.avatar.startsWith("file:") && d.avatar !== actor.avatar && !(await ownsImage(actor.id, d.avatar, "avatar"))) throw new Friendly("That picture didn't upload properly. Try it once more.");
  const edited = [...new Set([...actor.edited_fields, ...EDITABLE.filter((f) => d[f] !== actor[f])])];
  await sql`update users set ${sql({ ...d, nickname: d.nickname || d.name.split(" ")[0], edited_fields: edited })} where id = ${actor.id}`;
}

export const completeSetup = action("setup", z.object({ ...details, password }), async ({ password, ...d }, actor) => {
  if (!actor.must_change_password) throw new Friendly("Your pocket is already set up.");
  refuseDefault(password);
  const hash = await hashPassword(password);
  await saveDetails(actor, d);
  await sql.begin(async (tx) => {
    await tx`update credentials set password_hash = ${hash}, updated_at = now() where user_id = ${actor.id}`;
    await tx`update users set must_change_password = false, profile_completed = true, profile_completed_at = coalesce(profile_completed_at, now()) where id = ${actor.id}`;
  });
  await destroyOtherSessions(actor.id);
  await audit(actor, "profile set up and password changed", actor.email);
  await evaluateBadges(actor.id);
  await publish("staff", "people");
});

export const saveProfile = action("student", z.object(details), async (d, actor) => { await saveDetails(actor, d); await publish(actor.id, "me"); });

export const changePassword = action("student", z.object({ current: z.string().max(200), password }), async ({ current, password }, actor) => {
  await rateLimit(`pw:${actor.id}`, 5, 60, "Too many tries. Wait one minute, then try again.");
  refuseDefault(password);
  const [c] = await sql`select password_hash from credentials where user_id = ${actor.id}`;
  if (!(await verifyPassword(current, c.password_hash))) throw new Friendly("Your current password doesn't match. Try again.");
  await sql`update credentials set password_hash = ${await hashPassword(password)}, updated_at = now() where user_id = ${actor.id}`;
  await destroyOtherSessions(actor.id);
  await audit(actor, "password changed", actor.email);
});

export async function logout() { await destroySession(); redirect("/login"); }

export async function requestReset(raw: { email: string }): Promise<Result<null>> {
  try {
    const { email } = parse(z.object({ email: z.string().trim().toLowerCase().email("Type your full email address.") }), raw);
    await rateLimit(`forgot:${email}`, 3, 900, "We already sent a link. Check your inbox and spam folder, or ask a volunteer.");
    await rateLimit(`forgot-ip:${await clientIp()}`, 60, 60, "Lots of people are asking right now. Try again in a minute.");
    const [u] = await sql`select id, email from users where email = ${email} and active`;
    if (u) {
      const token = randomBytes(32).toString("base64url");
      await sql`delete from password_resets where user_id = ${u.id}`;
      await sql`insert into password_resets values (${sha(token)}, ${u.id}, now() + interval '1 hour')`;
      await sendResetMail(u.email, token);
    }
    return { ok: true, data: null };
  } catch (e) { return { ok: false, error: explain(e).error }; }
}
export async function resetPassword(raw: { token: string; password: string }): Promise<Result<null>> {
  try {
    const d = parse(z.object({ token: z.string().min(20).max(100), password }), raw);
    refuseDefault(d.password);
    const hash = await hashPassword(d.password);
    const [r] = await sql`delete from password_resets where token_hash = ${sha(d.token)} and expires_at > now() returning user_id`;
    if (!r) throw new Friendly("This link has expired or was already used. Ask for a new one.");
    await sql`update credentials set password_hash = ${hash}, updated_at = now() where user_id = ${r.user_id}`;
    await sql`delete from sessions where user_id = ${r.user_id}`;
    const [u] = await sql<User[]>`select * from users where id = ${r.user_id}`;
    await audit(u, "password changed by email link", u.email);
    await createSession(u.id);
    return { ok: true, data: null };
  } catch (e) { return { ok: false, error: explain(e).error }; }
}
