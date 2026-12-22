import Link from "next/link";
import { RefreshOn } from "@/components/live";
import { TaskBank } from "@/components/operator-tasks";
import { buttonVariants } from "@/components/ui/variants";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
import { closeFinishedTasks } from "@/lib/state";
import type { Task } from "@/lib/types";
export default async function Tasks() {
  await pageActor("operator"); await closeFinishedTasks();
  const [tasks, twists] = await Promise.all([sql<Task[]>`select * from tasks order by queue_order, mission_number nulls last, created_at`, sql<{ id: string; task_id: string; title: string; fired_at: Date | null }[]>`select id, task_id, title, fired_at from twists`]);
  return <><RefreshOn types={["event"]} /><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl">Task pocket</h1><Link href="/operator/tasks/new" className={buttonVariants()}>New mission</Link></div><TaskBank tasks={[...tasks]} twists={[...twists]} now={Date.now()} /></>;
}
