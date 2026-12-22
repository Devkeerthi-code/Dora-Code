import "server-only";
import { sql } from "./db";

export type Row = { user_id: string; rank: number; points: number; name: string; nickname: string; avatar: string; course: string; semester: string; badges: string[] };
const g = globalThis as unknown as { mpBoard?: { v: string; at: number; rows: Promise<Row[]> } };
async function load() {
  await sql`select refresh_leaderboard()`; // does nothing if it ran in the last 5 seconds
  return [...(await sql<Row[]>`select * from leaderboard_cache order by rank, name`)];
}
/** One read of the cached table serves everybody. v is the id of the latest signal, so a new signal always reloads. The ledger is never added up on a page view. */
export function getBoard(v = ""): Promise<Row[]> {
  const c = g.mpBoard;
  if (c && Date.now() - c.at < 1000 && (!v || c.v === v)) return c.rows;
  const rows = load();
  g.mpBoard = { v, at: Date.now(), rows };
  rows.catch(() => { g.mpBoard = undefined; });
  return rows;
}
