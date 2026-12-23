import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { connection } from "./db-connect";

const link = connection(process.env.DATABASE_URL!);
const make = () => postgres(link.url, {
  // Neon's pooler runs in transaction mode, which cannot keep prepared statements.
  prepare: false, max: Number(process.env.DATABASE_POOL_MAX ?? 8), idle_timeout: 20, connect_timeout: 15, onnotice: () => {}, ...link.options,
});
const g = globalThis as unknown as { mpSql?: ReturnType<typeof make> };
const pool = (g.mpSql ??= make());
type Sql = typeof pool;
export type Tx = postgres.TransactionSql;

// While a staff action runs, every query in it joins that action's transaction, so the action is all-or-nothing and undoable.
// Work the action starts for later (see laterInAction) runs outside it, but each of its queries is still recorded under the same action.
type Scope = { id: string; tx?: Tx; open?: boolean; later?: boolean; deferred?: boolean };
const current = new AsyncLocalStorage<Scope>();
const active = () => { const s = current.getStore(); return s?.open ? s.tx : null; };
const isQuery = (args: unknown[]) => Array.isArray(args[0]) && "raw" in (args[0] as object);
/** One short transaction that records its changes under action id. */
const recorded = <T>(id: string, fn: (t: Tx) => Promise<T>) => pool.begin(async (t) => { await t`select set_config('mp.action_id', ${id}, true)`; return fn(t); }) as Promise<T>;
export const sql = new Proxy(pool, {
  apply(_, __, args: Parameters<Sql>) {
    const s = current.getStore();
    if (s?.later && !s.open && isQuery(args)) {
      // Queries are lazy: kept as is, it can still be a piece of a bigger query; only running it on its own goes through a recorded transaction.
      const q = pool(...args), run = () => recorded(s.id, (t) => (t as unknown as Sql)(...args) as unknown as Promise<unknown>);
      return new Proxy(q, { get(target, key) {
        if (key === "then") return (ok?: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => run().then(ok, bad);
        if (key === "catch") return (bad: (e: unknown) => unknown) => run().catch(bad);
        if (key === "finally") return (f: () => void) => run().finally(f);
        const v = Reflect.get(target, key);
        return typeof v === "function" ? v.bind(target) : v;
      } });
    }
    return ((active() ?? pool) as Sql)(...args);
  },
  get(_, key) {
    const tx = active(), s = current.getStore();
    if (tx && key === "begin") return (fn: (t: Tx) => unknown) => tx.savepoint(fn as never); // nested transactions become savepoints
    if (s?.later && key === "begin") return (fn: (t: Tx) => Promise<unknown>) => recorded(s.id, fn);
    const from = (tx && key in tx ? tx : pool) as unknown as Record<PropertyKey, unknown>, v = from[key];
    return typeof v === "function" ? v.bind(from) : v;
  },
}) as Sql;
/** Runs fn as one undoable staff action. `undo` is its id when it changed, or will change, anything that can be put back. */
export async function inAction<T>(access: string, fn: () => Promise<T>): Promise<{ data: T; undo?: string }> {
  const scope: Scope = { id: randomUUID() };
  return pool.begin(async (tx) => {
    Object.assign(scope, { tx, open: true });
    try {
      await tx`select set_config('mp.action_id', ${scope.id}, true), set_config('mp.access', ${access}, true)`;
      const data = await current.run(scope, fn);
      const [c] = await tx`select exists (select 1 from change_log where action_id = ${scope.id}) changed`;
      return { data, undo: c.changed || scope.deferred ? scope.id : undefined };
    } finally { scope.open = false; } // work scheduled with after() runs later, outside the transaction
  }) as Promise<{ data: T; undo?: string }>;
}
/** Called inside a staff action that leaves work for later: returns its id and keeps its Undo button even if nothing changed yet. */
export function deferAction() {
  const s = current.getStore();
  if (!s?.open) return undefined;
  s.deferred = true;
  return s.id;
}
/** Runs fn as ordinary work, not part of any staff action. */
export const outsideAction = <T>(fn: () => T) => current.exit(fn);
/** Runs fn with its changes recorded under a staff action, so undoing that action takes them back too. */
export function recordUnder<T>(id: string | null | undefined, fn: () => Promise<T>): Promise<T> {
  return id ? current.run({ id, later: true }, fn) : fn();
}
export type Json = postgres.JSONValue;
export const json = (v: unknown) => sql.json(v as Json);

/** Runs reads as the restricted mp_student role, so row level security limits them to this student. */
export function asStudent<T>(userId: string, fn: (tx: Tx) => Promise<T>) {
  return pool.begin(async (tx) => { // never inside a staff transaction: the role change would leak into it
    await tx`select set_config('role', 'mp_student', true), set_config('app.user_id', ${userId}, true)`;
    return fn(tx);
  }) as Promise<T>;
}
