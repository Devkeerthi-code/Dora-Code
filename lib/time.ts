import type { Task } from "./types";

export const GRACE_SECONDS = 5;
type Timed = Pick<Task, "status" | "released_at" | "duration_seconds" | "paused_at" | "paused_seconds">;
const ms = (d: Date | string) => new Date(d).getTime();

/** Milliseconds left. While paused, the clock stands still at the moment of pausing. */
export function remainingMs(t: Timed, now: number): number {
  if (!t.released_at) return 0;
  const clock = t.paused_at ? ms(t.paused_at) : now;
  return ms(t.released_at) + (t.duration_seconds + t.paused_seconds) * 1000 - clock;
}
export const isOpen = (t: Timed, now: number) => t.status === "live" && remainingMs(t, now) > 0;
/** The server accepts work for a few extra seconds, to forgive slow Wi-Fi. */
export const canSubmit = (t: Timed, now: number) => t.status === "live" && remainingMs(t, now) > -GRACE_SECONDS * 1000;

export function clock(msLeft: number) {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}
export function timelineStatus(i: { starts_at: Date | string; ends_at: Date | string; status_override: string | null }, now: number): "done" | "live" | "upcoming" {
  if (i.status_override) return i.status_override as "done";
  return now >= ms(i.ends_at) ? "done" : now >= ms(i.starts_at) ? "live" : "upcoming";
}
