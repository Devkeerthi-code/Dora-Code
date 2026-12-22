"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { markSubmission } from "@/actions/mentor";
import { marksOutOf, toMarks, toScores } from "@/lib/marks";
import { score, sum } from "@/lib/scoring";
import type { Answers, TaskField, Weights } from "@/lib/types";
import { cn, when } from "@/lib/utils";
import { AnswerList } from "./operator-tasks";
import { ActButton, Card, Field, Input, Note, Pill, Textarea } from "./ui";

export type MentorTask = { id: string; mission_number: number | null; title: string; status: string; max_points: number; weights: Weights; floor_percent: number; fields: TaskField[] };
export type MentorStudent = { id: string; name: string; usn: string; seat: string };
export type MentorSub = { id: string; task_id: string; user_id: string; answers: Answers; version: number; submitted_at: string; evidence: Record<string, unknown> | null; points: number | null;
  grading: { attempt: number; creativity: number; feedback: string; graded_by: string; version: number; override_points: number | null } | null };

const marked = (s: MentorSub) => !!s.grading && s.grading.version === s.version;

export function MentorBoard({ tasks, students, subs }: { tasks: MentorTask[]; students: MentorStudent[]; subs: MentorSub[] }) {
  const [taskId, setTaskId] = useState(tasks.find((t) => t.status === "live")?.id ?? tasks[0]?.id);
  const task = tasks.find((t) => t.id === taskId);
  if (!students.length) return <Note>No students are assigned to you yet. Ask the organisers to run the mentor assignment.</Note>;
  if (!task) return <Note>No mission has started yet. Work appears here as soon as a student sends it.</Note>;
  const mine = subs.filter((s) => s.task_id === task.id), who = new Map(students.map((s) => [s.id, s]));
  const todo = mine.filter((s) => !marked(s)).sort((a, b) => a.submitted_at.localeCompare(b.submitted_at)), done = mine.filter(marked);
  const missing = students.filter((s) => !mine.some((m) => m.user_id === s.id));
  const out = marksOutOf(task.max_points, task.weights);
  return <div className="grid gap-5">
    <nav aria-label="Missions" className="flex flex-wrap gap-2">{tasks.map((t) => {
      const left = subs.filter((s) => s.task_id === t.id && !marked(s)).length;
      return <button key={t.id} type="button" aria-pressed={t.id === task.id} onClick={() => setTaskId(t.id)}
        className={cn("min-h-11 rounded-control border-2 border-line bg-card px-3 font-bold", t.id === task.id && "border-primary bg-primary text-white")}>
        {t.mission_number ? `Mission ${String(t.mission_number).padStart(2, "0")}` : t.title}{left > 0 && <span className="ml-2 rounded-full bg-accent px-2 text-white">{left}</span>}</button>;
    })}</nav>
    <Card className="grid gap-2"><h2 className="text-2xl">{task.title}</h2>
      <p><strong>{todo.length}</strong> to mark, <strong>{done.length}</strong> marked, <strong>{missing.length}</strong> not sent yet.</p>
      <p className="text-sm">You give up to <strong>{out.mission}</strong> Doracakes for the mission and up to <strong>{out.creativity}</strong> for creativity. Taking part
        ({Math.round((task.max_points * task.weights.participation) / 100)}) and the speed bonus (up to {Math.round((task.max_points * task.weights.speed) / 100)}) are added automatically,
        and anyone who genuinely tried gets at least {task.floor_percent}% of {task.max_points}.</p></Card>
    {todo.map((s) => <MarkCard key={s.id} task={task} sub={s} student={who.get(s.user_id)!} />)}
    {done.length > 0 && <details className="grid gap-3"><summary className="cursor-pointer font-heading text-xl font-bold">Already marked ({done.length})</summary>
      <div className="mt-3 grid gap-3">{done.map((s) => <MarkCard key={s.id} task={task} sub={s} student={who.get(s.user_id)!} />)}</div></details>}
    {missing.length > 0 && <details className="rounded-card border-2 border-line bg-card p-4"><summary className="font-bold">Not sent yet ({missing.length})</summary>
      <ul className="mt-2 text-sm sm:columns-2">{missing.map((m) => <li key={m.id}>{m.name}{m.seat && `, seat ${m.seat}`}</li>)}</ul></details>}
  </div>;
}

function MarkCard({ task, sub, student }: { task: MentorTask; sub: MentorSub; student: MentorStudent }) {
  const router = useRouter(), out = marksOutOf(task.max_points, task.weights), was = sub.grading && toMarks(sub.grading, out);
  const [mission, setMission] = useState(was ? String(was.mission) : ""), [creativity, setCreativity] = useState(was ? String(was.creativity) : "");
  const [note, setNote] = useState(sub.grading?.graded_by === "mentor" ? sub.grading.feedback : "");
  const m = Number(mission), c = Number(creativity);
  const valid = mission !== "" && creativity !== "" && Number.isInteger(m) && Number.isInteger(c) && m >= 0 && c >= 0 && m <= out.mission && c <= out.creativity;
  const preview = valid ? sum(score({ max: task.max_points, weights: task.weights, floorPercent: task.floor_percent, ...toScores({ mission: m, creativity: c }, out), speedRank: null, validCount: 0 })) : null;
  return <Card className="grid gap-4" data-testid="mark-card">
    <div className="flex flex-wrap items-center gap-2"><h3 className="text-xl">{student.name}</h3><span className="text-sm">{student.usn}{student.seat && `, seat ${student.seat}`}</span>
      <span className="ml-auto text-sm" suppressHydrationWarning>Sent {when(sub.submitted_at)}</span>
      {sub.grading && !marked(sub) && <Pill className="bg-bell text-[#0F2A3F]">Changed since it was marked</Pill>}{marked(sub) && <Pill>{sub.points ?? 0} Doracakes so far</Pill>}</div>
    {sub.grading?.override_points != null && marked(sub) && <Note tone="warn">The organisers set this score to {sub.grading.override_points} by hand, so your marks won&apos;t change it. Ask them if it should change.</Note>}
    <AnswerList fields={task.fields} answers={sub.answers} evidence={sub.evidence} />
    <form className="grid gap-3 rounded-control bg-soft p-3" onSubmit={(e) => e.preventDefault()}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`Mission (0 to ${out.mission})`}>{(f) => <Input {...f} type="number" inputMode="numeric" min={0} max={out.mission} step={1} value={mission} onChange={(e) => setMission(e.target.value)} />}</Field>
        <Field label={`Creativity (0 to ${out.creativity})`}>{(f) => <Input {...f} type="number" inputMode="numeric" min={0} max={out.creativity} step={1} value={creativity} onChange={(e) => setCreativity(e.target.value)} />}</Field>
      </div>
      <Field label="A note for the student (optional)">{(f) => <Textarea {...f} rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      <div className="flex flex-wrap items-center gap-3">
        <ActButton disabled={!valid} act={() => markSubmission({ id: sub.id, version: sub.version, mission: m, creativity: c, feedback: note })} done={() => { router.refresh(); return "Saved, the leaderboard is updated ✓"; }}>{marked(sub) ? "Update marks" : "Save marks"}</ActButton>
        <p className="text-sm" aria-live="polite">{preview !== null ? <>They get <strong>{preview}</strong> Doracakes now, plus any speed bonus when the mission closes.</> : mission !== "" || creativity !== "" ? `Use whole numbers up to ${out.mission} and ${out.creativity}.` : ""}</p>
      </div>
    </form>
  </Card>;
}
