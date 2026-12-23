"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { callVolunteer, cancelTicket, completeTwist, spinTheme } from "@/actions/student";
import type { PublicTask } from "@/lib/state";
import { isOpen } from "@/lib/time";
import type { Answers, TaskField } from "@/lib/types";
import { imageUrl } from "@/lib/utils";
import { ISSUES, SPIN_THEMES } from "@/lib/wheel";
import { cue } from "./anim/popups";
import { Countdown, useStatus } from "./dashboard";
import { Helper } from "./helper";
import { Cakes, Icon } from "./icons";
import { useLive, useTick } from "./live";
import { CopyBox, Markdown } from "./markdown";
import { T } from "./site";
import { ActButton, Button, Card, Check, Dialog, Field, Input, Note, Pill, Select, Textarea, useAct } from "./ui";
import { ImageInput } from "./upload";

function FieldInput({ f, value, set, disabled }: { f: TaskField; value: string | string[] | undefined; set: (v: string | string[]) => void; disabled: boolean }) {
  const label = <>{f.label}{!f.required && <span className="font-normal text-muted"> (optional)</span>}</>, s = typeof value === "string" ? value : "";
  if (f.type === "checklist" || f.type === "choice") {
    const many = f.type === "checklist", list = Array.isArray(value) ? value : [];
    return <fieldset disabled={disabled}><legend className="mb-1 font-bold">{label}</legend>{f.help && <p className="text-sm text-muted">{f.help}</p>}{f.options?.map((o) => <label key={o} className="flex items-start gap-3 py-1.5"><input type={many ? "checkbox" : "radio"} name={f.id} className="mt-0.5 size-5 shrink-0 accent-(--primary)" checked={many ? list.includes(o) : s === o} onChange={(e) => set(many ? (e.target.checked ? [...list, o] : list.filter((x) => x !== o)) : o)} />{o}</label>)}</fieldset>;
  }
  return <Field label={label} help={f.help}>{(p) => f.type === "long_text" ? <Textarea {...p} rows={6} maxLength={12000} value={s} disabled={disabled} onChange={(e) => set(e.target.value)} />
    : f.type === "image" ? <ImageInput id={p.id} kind="submission" value={s} disabled={disabled} onChange={set} />
    : <Input {...p} type="text" inputMode={f.type === "url" ? "url" : undefined} placeholder={f.type === "url" ? (f.link === "github" ? "https://github.com/your-name/your-gadget" : "https://") : undefined} maxLength={500} value={s} disabled={disabled} onChange={(e) => set(e.target.value)} />}</Field>;
}

function SubmitForm({ task, onDraft }: { task: PublicTask; onDraft: (d: string) => void }) {
  const { now, me, refreshMe } = useLive(), { sub } = useStatus(task);
  const key = `mp_draft:${me.id}:${task.id}`;
  const [answers, setAnswers] = useState<Answers>(sub?.answers ?? {}), [ready, setReady] = useState(false), [state, setState] = useState<{ busy?: boolean; error?: string; saved?: boolean }>({});
  useTick();
  const open = isOpen(task, now()), theme = me.spins.find((s) => s.task_id === task.id)?.theme;
  useEffect(() => { try { const d = localStorage.getItem(key); if (d) setAnswers(JSON.parse(d)); } catch { /* an unreadable draft is ignored */ } setReady(true); }, [key]);
  useEffect(() => { if (!ready) return; const t = setTimeout(() => { try { localStorage.setItem(key, JSON.stringify(answers)); } catch { /* private mode */ } }, 300); onDraft(task.fields.filter((f) => f.type !== "image" && answers[f.id]?.length).map((f) => `${f.label}: ${[answers[f.id]].flat().join("; ")}`).join("\n").slice(0, 8000)); return () => clearTimeout(t); }, [answers, key, ready, onDraft, task.fields]);
  async function submit() {
    setState({ busy: true });
    // Slow or dropped Wi-Fi: try three times before giving up. Sending the same work twice is harmless.
    for (let i = 0; i < 3; i++) {
      const r = await fetch("/api/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task_id: task.id, answers }) }).catch(() => null);
      if (r?.ok) { setState({ saved: true }); cue("submitted"); await refreshMe(); return; }
      if (r && r.status < 500) return setState({ error: (await r.json().catch(() => null))?.error ?? "Something went wrong. Try again." });
      await new Promise((ok) => setTimeout(ok, 1000 * (i + 1)));
    }
    setState({ error: "We couldn't reach the server. Your draft is saved here, so check your internet and tap submit again." });
  }
  return <Card className="grid gap-5"><h2 className="text-2xl"><T k="task.submit_heading" /></h2>
    {sub && <Note tone="good"><strong data-testid="submitted"><T k="task.submitted" /></strong> {open && <T k="task.submitted_body" />}</Note>}
    {!open && <Note><T k={sub ? "task.locked" : "task.locked_missed"} /></Note>}
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {task.fields.map((f) => <FieldInput key={f.id} f={f} value={answers[f.id] ?? (task.has_theme_wheel && f.id === "theme" ? theme : undefined)} disabled={!open} set={(v) => { setState({}); setAnswers((a) => ({ ...a, [f.id]: v })); }} />)}
      {state.error && <Note tone="bad">{state.error}</Note>}
      {open && <Button type="submit" size="lg" variant="accent" disabled={state.busy}>{state.busy ? "Sending…" : <T k={sub ? "task.resubmit" : "task.submit"} />}</Button>}
    </form></Card>;
}

function Wheel({ task }: { task: PublicTask }) {
  const { me, now, refreshMe } = useLive(), { run, pending, say } = useAct(), mine = me.spins.find((s) => s.task_id === task.id)?.theme;
  const [angle, setAngle] = useState(0), [shown, setShown] = useState(mine), n = SPIN_THEMES.length, colors = ["#1C7F98", "#E60000", "#0F2A3F", "#8A4B12", "#5A3E9B"];
  const spin = () => run(() => spinTheme({ task_id: task.id }), (theme) => { setAngle(1800 - (SPIN_THEMES.indexOf(theme) + 0.5) * (360 / n)); setTimeout(() => { setShown(theme); refreshMe(); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 3100); });
  return <Card className="grid justify-items-center gap-4 text-center"><h2 className="text-2xl">Spin the theme</h2><p>Everybody gets their own design theme. Give your gadget this look!</p>
    <div className="relative"><span aria-hidden="true" className="absolute -top-2 left-1/2 z-10 h-7 w-5 -translate-x-1/2 bg-bell [clip-path:polygon(0_0,100%_0,50%_100%)]" />
      <svg viewBox="-100 -100 200 200" width="240" height="240" aria-hidden="true" style={{ transform: `rotate(${angle}deg)`, transition: "transform 3s cubic-bezier(.15,.8,.2,1)" }}>{SPIN_THEMES.map((t, i) => { const a = (i * 2 * Math.PI) / n - Math.PI / 2, b = a + (2 * Math.PI) / n; return <g key={t}><path d={`M0 0L${96 * Math.cos(a)} ${96 * Math.sin(a)}A96 96 0 0 1 ${96 * Math.cos(b)} ${96 * Math.sin(b)}Z`} fill={colors[i]} stroke="#fff" strokeWidth="2" /><text transform={`rotate(${((a + b) / 2) * (180 / Math.PI)})`} x="54" y="4" fill="#fff" fontSize="11" fontWeight="700" textAnchor="middle">{t}</text></g>; })}<circle r="14" fill="#FFC93C" stroke="#0F2A3F" strokeWidth="3" /></svg></div>
    {shown ? <p className="text-xl" role="status">Your theme is <strong data-testid="my-theme">{shown}</strong></p> : <Button size="lg" variant="bell" onClick={spin} disabled={pending || angle > 0 || !isOpen(task, now())}>Spin the wheel</Button>}{say}</Card>;
}

function Twists({ task }: { task: PublicTask }) {
  const { event, me, now } = useLive();
  return <>{event.twists.filter((w) => w.task_id === task.id).map((w) => <Card key={w.id} className="grid gap-3 border-accent"><h2 className="text-xl text-accent">Gadget Malfunction: {w.title}</h2><p className="whitespace-pre-line">{w.body}</p>
    {w.bonus_points > 0 && <p className="flex items-center gap-2 font-bold">Bonus: <Cakes n={w.bonus_points} /></p>}
    {me.twists_done.includes(w.id) ? <Note tone="good">Fixed! Great recovery.</Note> : isOpen(task, now()) && <TwistForm id={w.id} />}</Card>)}</>;
}
function TwistForm({ id }: { id: string }) {
  const [note, setNote] = useState(""), { run, pending, say } = useAct();
  return <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); run(() => completeTwist({ twist_id: id, note }), "Fixed! Great recovery."); }}><Field label="How did you fix it?" help="One or two sentences is enough.">{(f) => <Textarea {...f} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>{say}<Button type="submit" variant="accent" disabled={pending}>I fixed it</Button></form>;
}

export function Stuck({ taskId }: { taskId: string | null }) {
  const { me } = useLive(), { run, pending, say } = useAct(), t = me.ticket;
  const [open, setOpen] = useState(false), [issue, setIssue] = useState<(typeof ISSUES)[number]>(ISSUES[1]), [seat, setSeat] = useState(me.seat);
  if (t && t.status !== "cancelled" && t.status !== "resolved") return <Card className="grid gap-2 border-bell" data-testid="ticket"><p className="font-heading text-xl font-bold" role="status">{t.status === "waiting" ? `Waiting. You're number ${t.position} in the queue.` : `${t.volunteer ?? "A volunteer"} is on the way!`}</p><p>Seat {t.seat}. {t.issue}. Keep trying while you wait, asking for help never affects your points.</p>{t.tip && <Note tone="warn"><strong>Doraemon tip:</strong> {t.tip}</Note>}{t.notes && <Note><strong>Notes from {t.volunteer ?? "your helper"}:</strong> <span className="whitespace-pre-wrap">{t.notes}</span></Note>}<div><ActButton variant="outline" act={() => cancelTicket({})}>Cancel, I&apos;m okay now</ActButton></div></Card>;
  return <>{t?.status === "resolved" && <Note tone="good">Resolved! Glad you&apos;re moving again.</Note>}<Button variant="outline" size="lg" className="w-full" onClick={() => setOpen(true)}><Icon name="arm" size={30} /><T k="stuck.button" /></Button>
    <Dialog open={open} onOpenChange={setOpen} title="Call a volunteer"><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run(() => callVolunteer({ task_id: taskId, issue, seat }), () => { setOpen(false); }); }}>
      <Field label="What's going on?">{(f) => <Select {...f} value={issue} onChange={(e) => setIssue(e.target.value as typeof issue)}>{ISSUES.map((i) => <option key={i}>{i}</option>)}</Select>}</Field>
      <Field label="Your seat or table number">{(f) => <Input {...f} required value={seat} maxLength={30} onChange={(e) => setSeat(e.target.value)} />}</Field>{say}<Button type="submit" size="lg" disabled={pending}>Call a volunteer</Button></form></Dialog></>;
}

export function TaskView({ id }: { id: string }) {
  const { event, me } = useLive(), task = event.tasks.find((t) => t.id === id), draft = useRef("");
  const [ticks, setTicks] = useState<string[]>([]), onDraft = useCallback((d: string) => { draft.current = d; }, []), key = `mp_ticks:${me.id}:${id}`;
  useEffect(() => { try { setTicks(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch { /* start fresh */ } }, [key]);
  if (!task) return <Card className="grid gap-3 text-center" data-testid="task-gone"><p className="text-lg"><T k="task.gone" /></p><Link href="/" className="font-bold text-primary underline">Back to the pocket</Link></Card>;
  const sub = me.submissions.find((s) => s.task_id === id);
  const tick = (c: string, on: boolean) => { const next = on ? [...ticks, c] : ticks.filter((x) => x !== c); setTicks(next); localStorage.setItem(key, JSON.stringify(next)); };
  return <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
    <div className="grid grid-cols-1 gap-5">
      <header className="grid gap-3">{task.image && <img src={imageUrl(task.image)} alt="" className="max-h-52 rounded-card object-contain" />}<h1 className="text-3xl sm:text-4xl">{task.title}</h1>
        <div className="flex flex-wrap items-center gap-3">{task.status === "live" ? <Countdown task={task} big /> : <Pill>Closed</Pill>}<Pill>Up to <Cakes n={task.max_points} size={18} /></Pill></div>{task.paused_at && <Note tone="warn"><T k="task.paused" /></Note>}</header>
      {sub?.status === "graded" && <Card className="grid gap-2 border-bell" data-testid="feedback"><p className="flex items-center gap-2 text-xl">You earned <Cakes n={sub.points ?? 0} size={28} /></p><p>{sub.feedback}</p>{task.status === "live" && <p className="text-sm text-muted">Any speed bonus is added when the timer ends.</p>}</Card>}
      <Twists task={task} />
      <Card><p className="text-lg">{task.story}</p><Markdown>{task.instructions}</Markdown></Card>
      {task.has_theme_wheel && <Wheel task={task} />}
      {task.checklist.length > 0 && <Card><h2 className="mb-2 text-xl"><T k="task.checklist" /></h2>{task.checklist.map((c) => <Check key={c} label={c} checked={ticks.includes(c)} onChange={(e) => tick(c, e.target.checked)} />)}</Card>}
      {(task.beginner_help.length > 0 || task.starter_prompt) && <details className="rounded-card border-2 border-line bg-card p-4"><summary className="min-h-11 content-center font-heading text-xl font-bold"><T k="task.help" /></summary>
        <ol className="my-3 ml-6 grid list-decimal gap-2">{task.beginner_help.map((h) => <li key={h}>{h}</li>)}</ol>{task.starter_prompt && <><h3><T k="task.starter" /></h3><CopyBox text={task.starter_prompt} label="Copy this prompt" /></>}</details>}
    </div>
    <div className="grid grid-cols-1 gap-5"><SubmitForm key={task.id} task={task} onDraft={onDraft} /><Stuck taskId={task.id} /></div>
    <Helper taskId={task.id} draft={() => draft.current} />
  </div>;
}
