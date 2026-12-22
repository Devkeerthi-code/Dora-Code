import "server-only";
import type { z } from "zod";
import { requireActor, type Access } from "./auth";
import { after } from "next/server";
import { deferAction, inAction, json, recordUnder, sql } from "./db";
import { Friendly, GENERIC_ERROR } from "./errors";
import type { User } from "./types";

const STAFF: Access[] = ["staff", "mentor", "operator", "master"];
export type Result<T> = { ok: true; data: T; undo?: string } | { ok: false; error: string };

export function explain(e: unknown): { error: string; status: number } {
  if (e instanceof Friendly) return { error: e.message, status: e.status };
  console.error("unexpected error:", e instanceof Error ? `${e.name}: ${e.message}` : "unknown");
  return { error: GENERIC_ERROR, status: 500 };
}
export function parse<S extends z.ZodType>(schema: S, raw: unknown): z.output<S> {
  const r = schema.safeParse(raw);
  if (!r.success) throw new Friendly(r.error.issues[0]?.message ?? "Please check what you typed and try again.");
  return r.data;
}
/** A server action with a permission check, Zod validation and friendly errors. */
export function action<S extends z.ZodType, R>(access: Access, schema: S, fn: (input: z.output<S>, actor: User) => Promise<R>) {
  return async (raw: z.input<S>): Promise<Result<R>> => {
    try {
      const actor = await requireActor(access), input = parse(schema, raw);
      // Staff changes are recorded so they can be undone; students' own changes are not.
      if (!STAFF.includes(access)) return { ok: true, data: await fn(input, actor) };
      return { ok: true, ...(await inAction(access, () => fn(input, actor))) };
    } catch (e) {
      return { ok: false, error: explain(e).error };
    }
  };
}
/** Same idea for route handlers. */
export const handler = <C>(fn: (req: Request, ctx: C) => Promise<Response>) => async (req: Request, ctx: C) => {
  try { return await fn(req, ctx); } catch (e) { const { error, status } = explain(e); return Response.json({ error }, { status }); }
};

export async function audit(actor: Pick<User, "id" | "email"> | null, what: string, target = "", before: unknown = null, after: unknown = null) {
  await sql`insert into audit_log(actor_id, actor_email, action, target, before, after)
    values (${actor?.id ?? null}, ${actor?.email ?? "system"}, ${what}, ${target}, ${json(before)}, ${json(after)})`;
}

/** Work a staff action leaves for after the response. Its changes are undone together with the action. */
export function laterInAction(fn: () => Promise<unknown>) {
  const id = deferAction();
  after(() => recordUnder(id, fn));
}
