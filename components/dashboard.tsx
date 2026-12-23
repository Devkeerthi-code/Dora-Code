"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { checkIn } from "@/actions/extras";
import type { PublicTask } from "@/lib/state";
import { clock, remainingMs, timelineStatus } from "@/lib/time";
import { cn, imageUrl, speakerFor, timeOf } from "@/lib/utils";
import { useBoard } from "./board";
import { Helper } from "./helper";
import { Avatar, Cakes, HelperFace, Icon } from "./icons";
import { useLive, useTick } from "./live";
import { Sections } from "./sections";
import { Slot, T, useSite } from "./site";
import { Button, buttonVariants, Card, Input, Pill, useAct } from "./ui";
import { CelHero } from "./cel-hero";

export function Countdown({ task, big }: { task: PublicTask; big?: boolean }) {
  const { now } = useLive();
  useTick();
  const left = remainingMs(task, now()), hurry = left < 120_000 && !task.paused_at;
  return <span role="timer" className={cn("inline-flex items-center gap-2 font-heading font-bold tabular-nums", big ? "text-4xl sm:text-5xl" : "text-2xl", hurry && "text-accent")}><Icon name="clock" size={big ? 40 : 28} /><span data-testid="countdown" suppressHydrationWarning>{clock(left)}</span>{task.paused_at && <Pill>Paused</Pill>}</span>;
}
export function useStatus(task: PublicTask) {
  const sub = useLive().me.submissions.find((s) => s.task_id === task.id);
  return { sub, label: !sub ? "Not started" : sub.status === "graded" ? "Graded" : "Submitted" };
}
function LiveCard({ task }: { task: PublicTask }) {
  const { label } = useStatus(task);
  return <article data-testid="live-task" className="pocket filmstrip from-pocket grid justify-items-center gap-3 px-6 pt-12 pb-12 text-center sm:px-16">
    {task.image && <img src={imageUrl(task.image)} alt="" className="max-h-40 rounded-control object-contain" />}
    <h3 className="text-2xl sm:text-3xl">{task.title}</h3>
    <Countdown task={task} />
    <p className="flex flex-wrap justify-center gap-2"><Pill>Up to <Cakes n={task.max_points} size={18} /></Pill><Pill data-testid="task-status">{label}</Pill></p>
    <Link href={`/task/${task.id}`} className={buttonVariants({ size: "lg", variant: "accent" })}><T k="tasks.open" /></Link>
  </article>;
}
// Character-card colours: each mission keeps its own soft wash, like a cast line-up.
const WASHES = ["wash-orange", "wash-yellow", "wash-pink", "wash-peach", "wash-green", "wash-sky"];
const PROPS = ["pocket", "robot", "door", "team", "clock", "star"]; // blueprint, AI machine, Anywhere Door, Mini-Doras, Time Machine, final gadget
function PastCard({ task }: { task: PublicTask }) {
  const { sub, label } = useStatus(task), n = (task.mission_number ?? 1) - 1;
  return <li className={cn("mission-card", WASHES[n % WASHES.length])}>
    <div className="mission-card-body">
      <span className="mission-card-art">{task.image ? <img src={imageUrl(task.image)} alt="" className="h-full w-full object-contain" /> : <Icon name={PROPS[n % PROPS.length] as "pocket"} size={88} />}</span>
      <div className="flex items-start justify-between gap-3"><Link href={`/task/${task.id}`} className="font-heading text-lg font-bold underline-offset-4 hover:underline">{task.title}</Link>
        {sub?.points != null ? <Cakes n={sub.points} /> : <Pill>{sub ? label : "Missed"}</Pill>}</div>{sub?.feedback && <p className="mt-2">{sub.feedback}</p>}
    </div>
    <div className="mission-card-reflection" aria-hidden />
  </li>;
}
function Tasks() {
  const { event, me } = useLive();
  const live = event.tasks.filter((t) => t.status === "live"), past = event.tasks.filter((t) => t.status === "closed");
  return <section className="grid gap-4"><h2 className="text-2xl sm:text-3xl"><T k="tasks.heading" /></h2>
    {live.length ? live.map((t) => <LiveCard key={t.id + t.released_at} task={t} />) : <div className="pocket filmstrip grid justify-items-center gap-3 px-8 pt-12 pb-16 text-center" data-testid="no-tasks"><Icon name="propeller" size={64} /><p className="max-w-sm text-lg"><T k="tasks.empty" /></p></div>}
    {(past.length > 0 || me.submissions.length > 0) && <><h2 className="mt-3 text-xl"><T k="tasks.past" /></h2>{past.length ? <ul className="grid gap-x-4 gap-y-6 pt-10 sm:grid-cols-2 lg:grid-cols-3">{past.map((t) => <PastCard key={t.id} task={t} />)}</ul> : <p><T k="tasks.past_empty" /></p>}</>}
  </section>;
}
function CheckIn() {
  const { event, me, refreshMe } = useLive(), { run, pending, say } = useAct(), [code, setCode] = useState("");
  if (!event.checkin_open || me.checked_in) return null;
  return <Card><form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); run(() => checkIn({ code }), () => { refreshMe(); }); }}>
    <label className="grid flex-1 gap-1 font-bold">Check in with the 4 digits on the big screen<Input inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={(e) => setCode(e.target.value)} /></label><Button type="submit" disabled={pending}>I&apos;m here</Button></form>{say}</Card>;
}
function RankWidget() {
  const board = useBoard(false);
  if (!useSite().settings.toggles.leaderboard_visible) return null;
  return <Card className="grid content-start gap-1"><h2 className="text-lg"><T k="dashboard.rank" /></h2><p className="font-heading text-4xl font-bold text-primary">{board?.me ? `#${board.me.rank}` : "–"}<span className="ml-2 text-base text-muted">{board?.count ? `of ${board.count}` : ""}</span></p><Link href="/leaderboard" className="font-bold text-primary underline">See the Gadget Masters</Link></Card>;
}
function NextWidget() {
  const { event, now } = useLive();
  useTick(20_000);
  const next = event.timeline.find((i) => timelineStatus(i, now()) === "upcoming");
  return <Card className="grid content-start gap-1"><h2 className="text-lg"><T k="timeline.next" /></h2>{next ? <><p className="font-heading text-2xl font-bold">{next.title}</p><p suppressHydrationWarning>{timeOf(next.starts_at)}</p></> : <p><T k="timeline.empty" /></p>}<Link href="/timeline" className="font-bold text-primary underline">See the whole day</Link></Card>;
}
export function Announcements() {
  return <SpeechList items={useLive().event.announcements} />;
}
/** Announcements, each said by one of the organisers' characters. Also used on the welcome page. */
type Said = { id: number | string; body: string };
/** The organisers' characters take turns; without any, the Ask Doraemon picture speaks, then the app's own face. */
function useCast() {
  const { settings, content } = useSite();
  return settings.theme.speakers.length ? settings.theme.speakers : content["img.helper_avatar"] ? [content["img.helper_avatar"]] : [];
}
function Speaker({ a, cast }: { a: Said; cast: string[] }) {
  const who = speakerFor(a.id, cast), [broken, setBroken] = useState("");
  return <>
    {/* A character picture that was deleted or fails to load falls back to the app's own face. */}
    <span className="speaker-pop shrink-0">{who && broken !== who ? <img src={imageUrl(who)} alt="" onError={() => setBroken(who)} className="h-16 w-16 rounded-full object-contain" /> : <HelperFace size={64} />}</span>
    <p className="speech-bubble bubble-pop flex-1 rounded-card border-2 border-[#0F2A3F] bg-bell px-4 py-3 font-bold text-[#0F2A3F] [overflow-wrap:anywhere]">{a.body}</p>
  </>;
}
export function SpeechList({ items }: { items: Said[] }) {
  const cast = useCast();
  return items.length ? <ul className="grid gap-3" aria-label="Announcements" aria-live="polite">{items.map((a) => <li key={a.id} className="flex items-end gap-3"><Speaker a={a} cast={cast} /></li>)}</ul> : null;
}
/** A new announcement pops up on whichever page the student is on, said by a character, then steps away after a while. */
export function AnnouncementPop() {
  const { announcements } = useLive().event, cast = useCast();
  const [shown, setShown] = useState<Said | null>(null), seenHere = useRef("");
  useEffect(() => {
    const newest = announcements.reduce<(typeof announcements)[number] | null>((m, a) => (!m || a.created_at > m.created_at ? a : m), null);
    // shortcut: remembers only the newest one per browser, so two announcements sent seconds apart pop up as the latest only.
    if (!newest) return;
    // Storage can be blocked (private mode, strict settings): then it pops up once per visit instead of once ever.
    try { if (localStorage.getItem("mp_seen_news") === newest.id) return; localStorage.setItem("mp_seen_news", newest.id); }
    catch { if (seenHere.current === newest.id) return; }
    seenHere.current = newest.id;
    setShown(newest);
  }, [announcements]);
  // An announcement the operator clears or undoes leaves the screen at once.
  const gone = shown && !announcements.some((a) => a.id === shown.id);
  useEffect(() => { if (gone) setShown(null); }, [gone]);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(null), 15_000);
    return () => clearTimeout(t);
  }, [shown]);
  if (!shown) return null;
  return <div role="status" aria-live="polite" data-testid="announcement-pop" className="fixed bottom-20 left-3 right-24 z-20 flex max-w-md items-end gap-3 drop-shadow-[0_4px_6px_#0F2A3F55] sm:bottom-6">
    <Speaker a={shown} cast={cast} />
    <button type="button" onClick={() => setShown(null)} aria-label="Close" className="bubble-pop -ml-11 -mt-3 size-8 shrink-0 self-start rounded-full border-2 border-[#0F2A3F] bg-card text-lg font-bold leading-none text-[#0F2A3F]">×</button>
  </div>;
}
export function Dashboard() {
  const { me, event } = useLive(), { sections, theme } = useSite().settings;
  const scene = event.tasks.find((t) => t.status === "live")?.mission_number ?? event.tasks.filter((t) => t.status === "closed").length;
  return <div className="grid grid-cols-1 gap-6">
    <CheckIn />
    <Sections list={sections.dashboard} parts={{
      // The welcome page's blue cel, with the organisers' sketches behind; the corner number follows the mission on screen, like a scene number.
      hero: <CelHero images={theme.hero_images} className="rounded-card"><section className="storyboard-scene flex flex-wrap items-center gap-4 px-5 pt-9 pb-8 sm:px-8 sm:pb-10" data-scene={`Scene ${String(scene).padStart(2, "0")}`}><span className="rounded-full bg-white p-1"><Avatar value={me.avatar} size={72} /></span><div className="min-w-0"><h1 className="text-3xl text-white [overflow-wrap:anywhere] sm:text-4xl"><T k="dashboard.greeting" />, {me.nickname || me.name}!</h1><p className="mt-2 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-lg text-ink" data-testid="my-total"><Cakes n={me.total} size={26} /> <T k="dashboard.doracakes" /></p></div><div className="ml-auto"><Slot k="img.hero" alt="" className="max-h-32" /></div></section></CelHero>,
      announcement: <Announcements />, tasks: <Tasks />, leaderboard: <RankWidget />, timeline: <NextWidget />,
    }} />
    <Helper />
  </div>;
}
export function Timeline() {
  const { event, now } = useLive();
  useTick(20_000);
  if (!event.timeline.length) return <Card><T k="timeline.empty" /></Card>;
  const look = { done: ["bg-line", "Done"], live: ["bg-accent", "Live now"], upcoming: ["bg-card", "Coming up"] } as const;
  return <ol className="relative ml-4 grid gap-4 border-l-4 border-dashed border-primary pl-7">{event.timeline.map((i) => { const s = timelineStatus(i, now()); return <li key={i.id} className={cn("relative rounded-card border-2 bg-card p-4", s === "live" ? "border-accent border-3" : "border-line")} aria-current={s === "live" ? "step" : undefined}>
    <span aria-hidden="true" className={cn("absolute top-5 -left-[41px] size-5 rounded-full border-3 border-primary", look[s][0])} />
    <p className="flex flex-wrap items-center gap-x-3 font-bold text-muted"><span suppressHydrationWarning>{timeOf(i.starts_at)} to {timeOf(i.ends_at)}</span><span className={cn(s === "live" && "text-accent")}>{look[s][1]}</span></p><h2 className="text-xl">{i.title}</h2>{i.detail && <p>{i.detail}</p>}</li>; })}</ol>;
}
