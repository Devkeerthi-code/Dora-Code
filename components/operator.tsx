"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import * as op from "@/actions/operator";
import { handleTicket } from "@/actions/student";
import type { TimelineItem, Announcement } from "@/lib/state";
import { cn, when } from "@/lib/utils";
import { useTick } from "./live";
import { ActButton, Button, Card, Check, Dialog, Field, Input, Note, Select, Textarea, useAct } from "./ui";

/** Refreshes the server page after an action. */
const useDone = () => { const r = useRouter(); return (text?: string) => () => { r.refresh(); return text; }; };
/** datetime-local works in the operator's own time zone. */
const toLocal = (iso: string) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
const toIso = (local: string) => (local ? new Date(local).toISOString() : "");

export function FlipSwitch({ name, on, label, help, confirm }: { name: Parameters<typeof op.flipSwitch>[0]["name"]; on: boolean; label: string; help?: string; confirm?: string }) {
  const done = useDone();
  return <div className="grid gap-1 border-b border-line pb-3 last:border-0"><div className="flex items-center gap-3"><div className="flex-1"><p className="font-bold">{label}: {on ? "on" : "off"}</p>{help && <p className="text-sm">{help}</p>}</div><ActButton size="sm" variant={on ? "outline" : "primary"} confirm={on ? undefined : confirm} act={() => op.flipSwitch({ name, on: !on })} done={done()}>{on ? "Switch off" : "Switch on"}</ActButton></div></div>;
}
export function SyncPanel({ last, gone }: { last: string; gone: number }) {
  const { run, pending, say } = useAct(), done = useDone();
  return <Card className="grid content-start gap-3"><h2 className="text-xl">Registrations</h2><p>Last sync: {last}</p>{gone > 0 && <p>{gone} students are no longer in the sheet. Their accounts still work.</p>}
    <Button disabled={pending} onClick={() => run(() => op.syncNow({}), (d) => { done()(); return d; })}>{pending ? "Syncing…" : "Sync now"}</Button>
    <label className="grid gap-1 font-bold">Or upload the sheet as a CSV<input type="file" accept=".csv,text/csv" disabled={pending} className="font-normal" onChange={async (e) => { const input = e.currentTarget, f = input.files?.[0]; if (!f) return; const text = await f.text(); input.value = ""; run(() => op.importCsv({ text }), (d) => { done()(); return d; }); }} /></label>{say}</Card>;
}
export function EventForm({ startsAt, dateLabel }: { startsAt: string; dateLabel: string }) {
  const [start, setStart] = useState(""), [label, setLabel] = useState(dateLabel), { run, pending, say } = useAct(), done = useDone();
  useEffect(() => setStart(toLocal(startsAt)), [startsAt]);
  return <Card><form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); run(() => op.setEvent({ starts_at: toIso(start), date_label: label }), done("Saved ✓")); }}><h2 className="text-xl">Event day</h2><Field label="Event starts at" help="Profiles finished before this time earn the Early Bird badge.">{(f) => <Input {...f} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />}</Field><Field label="Date printed on certificates">{(f) => <Input {...f} placeholder="For example: 10 January 2027" value={label} onChange={(e) => setLabel(e.target.value)} />}</Field>{say}<Button type="submit" disabled={pending}>Save</Button></form></Card>;
}

export function AnnouncePanel({ list }: { list: Announcement[] }) {
  const [body, setBody] = useState(""), [pinned, setPinned] = useState(false), { run, pending, say } = useAct(), done = useDone();
  return <Card className="grid content-start gap-4"><h2 className="text-xl">Announcements</h2><form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); run(() => op.announce({ body, pinned }), () => { setBody(""); return done("Sent to every screen ✓")(); }); }}><Textarea aria-label="Announcement" rows={2} maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Type a message for everyone" /><Check label="Pin it to the top" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />{say}<Button type="submit" disabled={pending}>Send to everyone</Button></form>
    <ul className="grid gap-2">{list.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-control bg-soft p-3"><span className="flex-1 basis-48">{a.pinned && <strong>Pinned: </strong>}{a.body}</span><ActButton size="sm" variant="outline" act={() => op.editAnnouncement({ id: a.id, what: a.pinned ? "unpin" : "pin" })} done={done()}>{a.pinned ? "Unpin" : "Pin"}</ActButton><ActButton size="sm" variant="outline" act={() => op.editAnnouncement({ id: a.id, what: "clear" })} done={done()}>Clear</ActButton></li>)}</ul></Card>;
}
function TimelineForm({ item, close }: { item: TimelineItem | null; close: () => void }) {
  const [d, set] = useState({ title: item?.title ?? "", detail: item?.detail ?? "", start: toLocal(item?.starts_at ?? ""), end: toLocal(item?.ends_at ?? ""), status: item?.status_override ?? "" }), { run, pending, say } = useAct(), done = useDone();
  return <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); run(() => op.saveTimelineItem({ id: item?.id ?? null, title: d.title, detail: d.detail, starts_at: toIso(d.start), ends_at: toIso(d.end), status_override: (d.status || null) as "done" | null }), () => { close(); done()(); }); }}>
    <Field label="Title">{(f) => <Input {...f} required value={d.title} onChange={(e) => set({ ...d, title: e.target.value })} />}</Field><Field label="Details">{(f) => <Input {...f} value={d.detail} onChange={(e) => set({ ...d, detail: e.target.value })} />}</Field>
    <Field label="Starts">{(f) => <Input {...f} required type="datetime-local" value={d.start} onChange={(e) => set({ ...d, start: e.target.value })} />}</Field><Field label="Ends">{(f) => <Input {...f} required type="datetime-local" value={d.end} onChange={(e) => set({ ...d, end: e.target.value })} />}</Field>
    <Field label="Show it as">{(f) => <Select {...f} value={d.status} onChange={(e) => set({ ...d, status: e.target.value as "" })}><option value="">Follow the clock</option><option value="done">Done</option><option value="live">Live now</option><option value="upcoming">Coming up</option></Select>}</Field>{say}<Button type="submit" disabled={pending}>Save</Button></form>;
}
export function TimelinePanel({ items }: { items: TimelineItem[] }) {
  const [edit, setEdit] = useState<TimelineItem | null | "new">(null), done = useDone();
  return <Card className="grid content-start gap-3"><div className="flex items-center justify-between"><h2 className="text-xl">Timeline</h2><Button size="sm" onClick={() => setEdit("new")}>Add an item</Button></div>
    <ul className="grid gap-2">{items.map((i) => <li key={i.id} className="flex flex-wrap items-center gap-2 rounded-control bg-soft p-3"><span className="flex-1 basis-52"><strong>{i.title}</strong><span className="block text-sm" suppressHydrationWarning>{when(i.starts_at)} to {when(i.ends_at)}{i.status_override && `, shown as ${i.status_override}`}</span></span><Button size="sm" variant="outline" onClick={() => setEdit(i)}>Edit</Button><ActButton size="sm" variant="outline" confirm={`Remove “${i.title}” from the timeline?`} act={() => op.deleteTimelineItem({ id: i.id })} done={done()}>Remove</ActButton></li>)}</ul>
    <Dialog open={edit !== null} onOpenChange={() => setEdit(null)} title={edit === "new" ? "Add to the timeline" : "Edit timeline"}>{edit !== null && <TimelineForm item={edit === "new" ? null : edit} close={() => setEdit(null)} />}</Dialog></Card>;
}

type HelpRow = { id: string; status: string; name: string; seat: string; issue: string; task: string | null; volunteer: string | null; created_at: string; tip: string; notes: string; claimed_by: string | null };
const TIPS = ["Read the error out loud. The last line usually says what's needed.", "Try closing the tool and opening it again.", "Open “Beginner help” on the mission and copy the starter prompt.", "Paste the error into Ask Doraemon and tap “Show me the steps”."];
export function HelpQueue({ rows, now, me }: { rows: HelpRow[]; now: number; me: string }) {
  const [skew] = useState(() => now - Date.now()), done = useDone(), [tip, setTip] = useState<Record<string, string>>({}), [notes, setNotes] = useState<Record<string, string>>({});
  // The first draw uses the server's time so it matches the server's HTML exactly; the live clock takes over after.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useTick();
  if (!rows.length) return <Card className="text-center text-lg">Nobody is waiting. Nice work!</Card>;
  return <ul className="grid gap-3">{rows.map((r) => { const s = Math.max(0, Math.floor(((mounted ? Date.now() + skew : now) - new Date(r.created_at).getTime()) / 1000)), late = s >= 360 ? "red" : s >= 180 ? "orange" : "";
    return <li key={r.id} data-testid="help-row" data-late={late} className={cn("grid gap-3 rounded-card border-3 bg-card p-4 md:grid-cols-[1fr_auto]", late === "red" ? "border-accent" : late === "orange" ? "border-[#E07B00]" : "border-line")}>
      <div><p className="font-heading text-2xl font-bold">Seat {r.seat} <span className="text-lg">{r.name}</span></p><p>{r.issue}{r.task && `, on ${r.task}`}</p><p className="font-bold tabular-nums" suppressHydrationWarning>{late === "red" ? "Very late: " : late === "orange" ? "Getting late: " : ""}waiting {Math.floor(s / 60)} min {s % 60} s{r.volunteer && `. ${r.volunteer} is on it`}</p>{r.tip && <p className="text-sm">Tip sent: {r.tip}</p>}</div>
      <div className="grid content-start gap-2"><div className="flex flex-wrap gap-2">{r.status === "waiting" && <ActButton act={() => handleTicket({ id: r.id, what: "claim" })} done={done()}>I&apos;m on it</ActButton>}<ActButton variant="outline" act={() => handleTicket({ id: r.id, what: "resolve" })} done={done()}>Resolved</ActButton></div>
        <div className="flex gap-2"><Select aria-label="Doraemon tip" className="max-w-64" value={tip[r.id] ?? TIPS[0]} onChange={(e) => setTip({ ...tip, [r.id]: e.target.value })}>{TIPS.map((t) => <option key={t}>{t}</option>)}</Select><ActButton size="sm" variant="bell" act={() => handleTicket({ id: r.id, what: "tip", tip: tip[r.id] ?? TIPS[0] })} done={done()}>Send Doraemon tip</ActButton></div></div>
      {r.status === "claimed" && r.claimed_by === me ? <div className="grid gap-2 md:col-span-2"><Field label="Your notes for this student" help="The student sees these on their help card. Save as often as you like.">{(f) => <Textarea {...f} data-testid="help-notes" maxLength={1000} value={notes[r.id] ?? r.notes} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} placeholder="What you checked, what to try next, links..." />}</Field>
        <div><ActButton size="sm" act={() => handleTicket({ id: r.id, what: "note", note: notes[r.id] ?? r.notes })} done={done("Notes saved ✓")}>Save notes</ActButton></div></div>
        : r.notes && <p className="whitespace-pre-wrap md:col-span-2"><strong>Notes from {r.volunteer ?? "the helper"}:</strong> {r.notes}</p>}</li>; })}</ul>;
}

export type Person = { id: string; name: string; email: string; usn: string; total: number; unlocks: string[] };
export function PeopleTable({ people, badges }: { people: Person[]; badges: { key: string; name: string }[] }) {
  const [who, setWho] = useState<Person | null>(null), [points, setPoints] = useState(""), [reason, setReason] = useState(""), [badge, setBadge] = useState(badges[0]?.key ?? ""), a = useAct(), b = useAct(), done = useDone();
  return <><div className="overflow-x-auto rounded-card border-2 border-line bg-card"><table className="w-full min-w-[640px] text-left"><thead className="bg-soft"><tr><th className="p-3">Student</th><th>USN</th><th>Doracakes</th><th>Finale, for one student</th><th /></tr></thead><tbody>{people.map((p) => <tr key={p.id} className="border-t border-line"><td className="p-3"><strong>{p.name}</strong><span className="block text-sm text-muted">{p.email}</span></td><td>{p.usn}</td><td className="font-bold tabular-nums">{p.total}</td>
      <td><div className="flex flex-wrap gap-1 py-1">{(["feedback", "card", "certificate"] as const).map((s) => <ActButton key={s} size="sm" variant={p.unlocks.includes(s) ? "accent" : "outline"} act={() => op.unlockStep({ user_id: p.id, step: s, on: !p.unlocks.includes(s) })} done={done()}>{`${p.unlocks.includes(s) ? "Lock" : "Unlock"} ${s}`}</ActButton>)}</div></td><td className="pr-3"><Button size="sm" onClick={() => setWho(p)}>Award</Button></td></tr>)}</tbody></table></div>
    <Dialog open={!!who} onOpenChange={() => setWho(null)} title={`Award ${who?.name ?? ""}`}>{who && <div className="grid gap-5"><Field label="Reason" help="The student will see this.">{(f) => <Input {...f} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); a.run(() => op.awardPoints({ user_id: who.id, points: Number(points), reason }), () => { setPoints(""); return done("Done ✓")(); }); }}><Field label="Doracakes" help="Use a minus sign to take some away.">{(f) => <Input {...f} type="number" step={1} required value={points} onChange={(e) => setPoints(e.target.value)} />}</Field>{a.say}<Button type="submit" disabled={a.pending}>Give Doracakes</Button></form>
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); b.run(() => op.awardBadge({ user_id: who.id, key: badge, reason }), done("Badge awarded ✓")); }}><Field label="Badge">{(f) => <Select {...f} value={badge} onChange={(e) => setBadge(e.target.value)}>{badges.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</Select>}</Field>{b.say}<Button type="submit" variant="bell" disabled={b.pending}>Give badge</Button></form></div>}</Dialog></>;
}

export function FinaleButton({ n, name, on, open, close, confirm, warning }: { n: number; name: "feedback" | "cards" | "certificates"; on: boolean; open: string; close: string; confirm: string; warning?: string }) {
  const done = useDone();
  return <Card className={cn("grid content-start gap-3", on && "border-[#1c7c4a]")}><p className="font-heading text-lg font-bold">Step {n}: {on ? "open" : "not open"}</p>{warning && <Note tone="warn">{warning}</Note>}<ActButton size="lg" variant={on ? "outline" : "accent"} confirm={on ? undefined : confirm} act={() => op.flipSwitch({ name, on: !on })} done={done()}>{on ? close : open}</ActButton></Card>;
}
