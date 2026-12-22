import Link from "next/link";
import { EventForm, FlipSwitch, SyncPanel } from "@/components/operator";
import { RefreshOn } from "@/components/live";
import { TaskRow } from "@/components/operator-tasks";
import { Card, Note } from "@/components/ui";
import { aiReady, graderModel } from "@/lib/ai";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getSite } from "@/lib/site";
import { closeFinishedTasks } from "@/lib/state";
import type { Task } from "@/lib/types";
import { when } from "@/lib/utils";

export default async function Overview() {
  await pageActor("operator");
  await closeFinishedTasks();
  const [[n], live, [next], [sync], [jobs], [cost], asked, waiting, { settings }] = await Promise.all([
    sql`select count(*)::int students, count(*) filter (where must_change_password)::int unset, count(*) filter (where inactive_in_sheet)::int gone, (select count(*)::int from checkins) checked, (select count(*)::int from help_tickets where status='waiting') stuck from users where role='student' and active`,
    sql<Task[]>`select * from tasks where status = 'live' order by released_at desc`, sql<Task[]>`select * from tasks where status in ('queued','retracted') order by queue_order, mission_number limit 1`,
    sql`select * from sync_runs order by id desc limit 1`, sql`select count(*) filter (where status in ('pending','running'))::int waiting, count(*) filter (where status='failed')::int failed from grading_jobs`,
    sql`select coalesce(sum(cost_usd),0)::float total, coalesce(sum(input_tokens+output_tokens),0)::int tokens, count(*) filter (where purpose='helper')::int chats from ai_usage`,
    sql`select min(body) body, count(*)::int times, count(distinct user_id)::int people, t.title from helper_messages h left join tasks t on t.id = h.task_id where h.role = 'user' and body not like 'Give me a hint%' and body not like 'Show me the%' group by lower(regexp_replace(body, '[^[:alnum:]]+', ' ', 'g')), t.title order by times desc, max(h.created_at) desc limit 8`,
    sql`select name, email from users where role='student' and active and must_change_password order by name limit 300`, getSite()]);
  const usage = await sql`select coalesce(t.title,'Home page') title, count(*)::int questions, count(distinct h.user_id)::int people from helper_messages h left join tasks t on t.id=h.task_id where h.role='user' group by 1 order by 2 desc`;
  const stat = (label: string, value: string | number, href?: string) => <Card className="p-3"><p className="text-sm font-bold">{label}</p><p className="font-heading text-3xl font-bold text-primary">{value}</p>{href && <Link href={href} className="text-sm font-bold underline">Open</Link>}</Card>;
  return <><RefreshOn types={["event", "grading", "people", "help", "site", "finale"]} />
    {n.unset > 0 && <Note tone="warn"><details><summary className="font-bold">{n.unset} of {n.students} students still use the starter password. Ask them to log in and set up their profile.</summary><ul className="mt-2 columns-1 text-sm sm:columns-2 lg:columns-3">{waiting.map((w) => <li key={w.email}>{w.name || w.email} <span className="text-muted">{w.email}</span></li>)}</ul></details></Note>}
    {!aiReady() && <Note tone="bad">No AI key is set (Claude or Gemini), so AI grading and Ask Doraemon are off. You can still approve work by hand.</Note>}
    {jobs.failed > 0 && <Note tone="bad">{jobs.failed} submissions couldn&apos;t be graded by AI. Open the mission&apos;s monitor to approve them or try again.</Note>}
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">{stat("Students", n.students)}{stat("Checked in", n.checked)}{stat("Waiting for help", n.stuck, "/operator/help")}{stat("Being graded", jobs.waiting)}{stat("AI cost so far", `$${cost.total.toFixed(2)}`)}</div>
    <section className="grid gap-3"><h1 className="text-2xl">Live now</h1>{live.length ? live.map((t) => <TaskRow key={t.id} task={t} now={Date.now()} />) : <Card>Nothing is live.</Card>}{next && <><h2 className="text-xl">Next in the queue</h2><TaskRow task={next} now={Date.now()} next /></>}</section>
    <div className="grid gap-5 lg:grid-cols-2"><SyncPanel last={sync ? `${sync.source === "csv" ? "CSV upload" : "Google Sheet"}, ${when(sync.started_at)}: ${sync.error ? `stopped. ${sync.error}` : `${sync.added} added, ${sync.updated} updated`}` : "No sync has run yet."} gone={n.gone} />
      <Card className="grid content-start gap-3"><h2 className="text-xl">Switches</h2><FlipSwitch name="freeze" on={settings.toggles.freeze_leaderboard} label="Freeze the leaderboard" help="Everyone keeps seeing the board as it is now, until you switch this off for the big reveal." /><FlipSwitch name="checkin" on={settings.checkin.open} label="Check-in" help="Shows a changing 4-digit code on the big screen." /><FlipSwitch name="gallery" on={settings.gallery.open} label="Gadget Gallery and voting" /><FlipSwitch name="ai" on={settings.toggles.ai_grading} label="AI grading" help={`Model: ${graderModel()}`} /></Card>
      <EventForm startsAt={settings.event.starts_at} dateLabel={settings.event.date_label} />
      <Card className="grid content-start gap-2"><h2 className="text-xl">Where the room is stuck</h2><p>{cost.chats} helper answers, {cost.tokens.toLocaleString("en-IN")} AI tokens in total.</p>{usage.map((u) => <p key={u.title}><strong>{u.title}:</strong> {u.questions} questions from {u.people} students</p>)}{asked.length > 0 && <><h3 className="mt-2">Most-asked questions</h3><ul className="grid gap-1">{asked.map((a, i) => <li key={i} className="text-sm"><strong>{a.times}×</strong> {a.body.slice(0, 160)} <span className="text-muted">({a.title ?? "Home page"})</span></li>)}</ul></>}</Card></div>
    <Card className="flex flex-wrap items-center gap-4"><h2 className="text-xl">Download results</h2><a className="font-bold text-primary underline" href="/api/export?what=overall">Overall results (CSV)</a><a className="font-bold text-primary underline" href="/api/export?what=feedback">Feedback (CSV)</a></Card></>;
}
