import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "./db";
import { Friendly } from "./errors";
import type { User } from "./types";

const COOKIE = "mp_session";
const DAYS = 3; // longer than the event day, so nobody is logged out mid-task
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await sql`insert into sessions(token_hash, user_id, expires_at) values (${sha(token)}, ${userId}, now() + ${DAYS + " days"}::interval)`;
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES, path: "/", maxAge: DAYS * 86400 });
}
export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await sql`delete from sessions where token_hash = ${sha(token)}`;
  jar.delete(COOKIE);
}
/** Signs the user out everywhere except this browser. */
export async function destroyOtherSessions(userId: string) {
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  await sql`delete from sessions where user_id = ${userId} and token_hash <> ${sha(token)}`;
}

export const getActor = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [u] = await sql<User[]>`select u.* from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${sha(token)} and s.expires_at > now() and u.active`;
  return u ?? null;
});

export type Access = "setup" | "student" | "staff" | "mentor" | "operator" | "master";
// Mentors are staff (live updates, help queue) but never operators.
export const isOperator = (u: Pick<User, "role">) => u.role === "operator" || u.role === "master";
export function allowed(u: User, access: Access) {
  if (access === "setup") return true;
  if (access === "student") return true;
  if (access === "staff") return u.is_volunteer || u.role === "mentor" || isOperator(u);
  if (access === "mentor") return u.role === "mentor";
  if (access === "operator") return isOperator(u);
  return u.role === "master";
}
/** For route handlers and actions. */
export async function requireActor(access: Access): Promise<User> {
  const u = await getActor();
  if (!u) throw new Friendly("You've been logged out. Please log in again.", 401);
  if (u.must_change_password && access !== "setup") throw new Friendly("Finish setting up your profile first.", 403);
  if (!allowed(u, access)) throw new Friendly("Your account can't do that.", 403);
  return u;
}
/** For pages. */
export async function pageActor(access: Access): Promise<User> {
  const u = await getActor();
  if (!u) redirect("/login");
  if (u.must_change_password && access !== "setup") redirect("/profile/setup");
  if (!allowed(u, access)) redirect("/");
  return u;
}

export async function rateLimit(key: string, max: number, windowSeconds: number, message: string) {
  const [r] = await sql`select hit_rate_limit(${key}, ${max}, ${windowSeconds}) ok`;
  if (!r.ok) throw new Friendly(message, 429);
}
export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}
