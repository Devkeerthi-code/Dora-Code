import { notFound } from "next/navigation";
import { TaskEditor } from "@/components/operator-tasks";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
import type { TaskInput } from "@/lib/task-schema";
const blank: TaskInput = { id: null, title: "", mission_number: null, story: "", instructions: "", checklist: [], beginner_help: [], starter_prompt: "", fields: [{ id: "answer", type: "long_text", label: "Your answer", required: true }], image: "", has_theme_wheel: false, max_points: 100, duration_minutes: 30, weights: { participation: 20, mission: 50, creativity: 15, speed: 15 }, floor_percent: 60, auto_approve: true, rubric: "", example_answer: "", twist: { title: "", body: "", bonus_points: 0 } };
export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  await pageActor("operator");
  const { id } = await params;
  let initial = blank;
  if (id !== "new") {
    if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
    const [t] = await sql`select t.*, coalesce(p.rubric,'') rubric, coalesce(p.example_answer,'') example_answer, w.title twist_title, w.body twist_body, w.bonus_points twist_bonus from tasks t left join task_private p on p.task_id = t.id left join twists w on w.task_id = t.id where t.id = ${id} limit 1`;
    if (!t) notFound();
    initial = { ...(Object.fromEntries(Object.keys(blank).filter((k) => k in t).map((k) => [k, t[k]])) as TaskInput), duration_minutes: t.duration_seconds / 60, twist: { title: t.twist_title ?? "", body: t.twist_body ?? "", bonus_points: t.twist_bonus ?? 0 } };
  }
  return <><h1 className="text-2xl">{id === "new" ? "New mission" : "Edit mission"}</h1><TaskEditor initial={initial} /></>;
}
