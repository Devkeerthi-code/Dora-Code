import "server-only";
import postgres from "postgres";
import { connection } from "./db-connect";
import { sql } from "./db";

/** to: "all" (everyone, including the big screen), "staff", or one user id. */
export type Signal = { to: string; type: string; v: string };
type Client = { userId: string | null; staff: boolean; send: (s: Signal) => void };

const g = globalThis as unknown as { mpHub?: { clients: Set<Client>; ready?: Promise<unknown>; last: string } };
const hub = (g.mpHub ??= { clients: new Set(), last: `boot-${Date.now()}` });
/** The newest signal this server has heard, so a page that connects late can tell if it missed one. */
export const lastSignal = () => hub.last;

/** Signals carry no data, only "go and refetch", so nothing private can leak through them. */
export async function publish(to: string | string[], type: string) {
  const v = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  for (const t of Array.isArray(to) ? to : [to]) await sql`select pg_notify('mp_event', ${JSON.stringify({ to: t, type, v })})`;
}

const deliver = (s: Signal) => {
  hub.last = s.v;
  for (const c of hub.clients) if (s.to === "all" || (s.to === "staff" && c.staff) || s.to === c.userId) c.send(s);
};
export async function join(client: Client) {
  // LISTEN needs one direct connection per server instance; the pooler does not support it.
  hub.ready ??= (() => {
    const link = connection(process.env.DATABASE_URL!.replace("-pooler.", "."));
    const direct = postgres(link.url, { max: 1, connect_timeout: 15, onnotice: () => {}, ...link.options });
    let first = true;
    return direct.listen("mp_event", (raw) => deliver(JSON.parse(raw)), () => {
      if (!first) deliver({ to: "all", type: "resync", v: String(Date.now()) }); // reconnected: we may have missed something
      first = false;
    });
  })().catch((e) => { hub.ready = undefined; throw e; });
  await hub.ready;
  hub.clients.add(client);
  return () => { hub.clients.delete(client); };
}
