import type { EventState, Me } from "@/lib/state";
import type { CueName } from "./popups";

const set = (ids: string[]) => new Set(ids);
const added = (before: Set<string>, after: Set<string>) => [...after].some(id => !before.has(id));

/** Snapshot only data the app already has. No writes, fetches or permission changes. */
export function cueSnapshot(event: EventState, me: Me, activeSessions: string[]) {
  return {
    total: me.total,
    live: set(event.tasks.filter(t => t.status === "live").map(t => t.id)),
    closed: set(event.tasks.filter(t => t.status === "closed").map(t => t.id)),
    graded: set(me.submissions.filter(x => x.status === "graded").map(x => x.task_id)),
    twists: set(event.twists.map(w => w.id + w.fired_at)),
    badges: set(me.badges.map(b => b.key + ":" + b.variant)),
    announcements: set(event.announcements.map(a => a.id)),
    sessions: set(activeSessions),
    themes: set(me.spins.map(s => s.task_id + ":" + s.theme)),
    ticket: me.ticket ? { id: me.ticket.id, status: me.ticket.status } : null,
    checkedIn: me.checked_in,
  };
}
type Snapshot = ReturnType<typeof cueSnapshot>;

export function changedCues(was: Snapshot, next: Snapshot): CueName[] {
  const cues: CueName[] = [];
  // Important changes first; the UI queues several simultaneous events.
  if (added(was.twists, next.twists)) cues.push("surprise");
  if (added(was.graded, next.graded)) cues.push("approved");
  if (added(was.live, next.live)) cues.push("mission");
  if (added(was.badges, next.badges)) cues.push("badge");
  if (added(was.sessions, next.sessions)) cues.push("session");
  // New announcements are said in full by AnnouncementPop (components/dashboard.tsx), so no second, generic cue here.
  if (added(was.themes, next.themes)) cues.push("theme");
  if (next.checkedIn && !was.checkedIn) cues.push("checkin");
  if ([...next.closed].some(id => was.live.has(id))) cues.push("closed");
  if (next.ticket?.status === "resolved" && (was.ticket?.id !== next.ticket.id || was.ticket?.status !== "resolved")) cues.push("helped");
  else if (next.ticket?.status === "waiting" && was.ticket?.id !== next.ticket.id) cues.push("help");
  if (next.total > was.total) cues.push("reward");
  return cues;
}
