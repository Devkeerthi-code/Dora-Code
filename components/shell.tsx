"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { logout } from "@/actions/account";
import { markBadgesSeen } from "@/actions/student";
import { cn } from "@/lib/utils";
import { AppCues } from "./anim/app-cues";
import { BadgeIcon } from "./badge";
import { AnnouncementPop } from "./dashboard";
import { FinalePopup } from "./finale-popup";
import { Avatar, Cakes, HelperFace, Icon } from "./icons";
import { Collar } from "./ring-bell";
import { useLive, useSound } from "./live";
import { Slot, T } from "./site";
import { Button, Dialog } from "./ui";

const NAV = [["/", "Home", "pocket", "tab-red"], ["/leaderboard", "Masters", "star", "tab-orange"], ["/timeline", "Timeline", "clock", "tab-teal"], ["/profile", "Me", "robot", "tab-pink"]] as const;

export function StudentShell({ children }: { children: ReactNode }) {
  const path = usePathname(), { me, event, online } = useLive();
  return <div>
    <header className="relative bg-card"><div className="mx-auto flex max-w-5xl items-center gap-3 px-3 py-2">
      <Link href="/" className="flex items-center gap-2 font-heading text-lg font-bold"><Slot k="img.logo_doracode" alt="Dora-Code" className="h-9"><Icon name="bell" size={32} /></Slot><span className="max-[380px]:sr-only"><T k="site.name" /></span></Link>
      <nav aria-label="Main" className="-mb-2 ml-4 hidden gap-1 self-end sm:flex">{NAV.map(([href, label, , tab]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={cn("index-tab px-4 pb-2 font-heading font-semibold", tab)}>{label}</Link>)}
        {event.gallery_open && <Link href="/gallery" aria-current={path === "/gallery" ? "page" : undefined} className="index-tab tab-teal px-4 pb-2 font-heading font-semibold">Gallery</Link>}</nav>
      <div className="ml-auto flex items-center gap-3"><Cakes n={me.total} /><Link href="/profile" aria-label="My profile"><Avatar value={me.avatar} size={38} /></Link></div>
    </div>
      {/* A collar along the bottom of the bar; the bell hangs over the page below it. */}
      <Collar className="collar-bar" bell={42} />
      {(me.role !== "student" || me.is_volunteer) && <div className="bg-[#0F2A3F] text-white"><div className="mx-auto flex max-w-5xl flex-wrap gap-x-5 px-3 text-sm font-bold">
        {me.role === "mentor" ? <Link className="py-2 underline" href="/mentor">My students</Link> : me.role !== "student" && <Link className="py-2 underline" href="/operator">Operator console</Link>}{me.role === "master" && <Link className="py-2 underline" href="/master">Site editor</Link>}<Link className="py-2 underline" href="/operator/help">Help queue</Link></div></div>}
    </header>
    {!online && <p role="status" className="bg-bell px-3 py-2 text-center font-bold text-[#0F2A3F]"><T k="offline" /></p>}
    <main className="mx-auto max-w-5xl px-3 py-5">{children}</main>
    {/* The bottom padding keeps the last lines clear of the floating buttons. */}
    <footer className="mt-10 bg-primary px-3 pt-4 pb-40 text-center text-sm text-white sm:pb-28"><T k="site.footer" /><form action={logout} className="inline"><button className="ml-3 min-h-11 font-bold underline">Log out</button></form></footer>
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 flex bg-card shadow-[0_-2px_8px_#0f2a3f26] sm:hidden">{NAV.map(([href, label, icon, tab]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
      className={cn("index-strip grid flex-1 justify-items-center gap-0.5 pt-2.5 pb-1.5 text-xs font-bold", tab)}><Icon name={icon} size={24} />{label}</Link>)}</nav>
    <Celebrations /><TwistAlert /><AppCues /><AnnouncementPop />{me.role === "student" && <FinalePopup />}
  </div>;
}

export function Confetti({ n = 46 }: { n?: number }) {
  // Random positions are picked after the page loads, so the server and the browser draw the same (empty) thing first.
  const [bits, setBits] = useState<CSSProperties[]>([]);
  useEffect(() => { setBits(Array.from({ length: n }, (_, i) => ({ left: `${Math.random() * 100}%`, background: ["var(--primary)", "var(--accent)", "var(--bell)", "var(--door)"][i % 4], "--dx": `${Math.random() * 160 - 80}px`, "--spin": `${Math.random() * 900}deg`, "--time": `${1.4 + Math.random() * 1.4}s` }) as CSSProperties)); }, [n]);
  return <div aria-hidden="true">{bits.map((style, i) => <span key={i} className="confetti" style={style} />)}</div>;
}

function Celebrations() {
  const { me, event, refreshMe } = useLive(), chime = useSound();
  const [burst, setBurst] = useState(0), total = useRef(me.total), live = useRef(new Set(event.tasks.filter((t) => t.status === "live").map((t) => t.id)));
  useEffect(() => { if (me.total > total.current) { setBurst((n) => n + 1); chime([988, 1318, 1568]); } total.current = me.total; }, [me.total, chime]);
  useEffect(() => {
    const ids = event.tasks.filter((t) => t.status === "live").map((t) => t.id);
    if (ids.some((id) => !live.current.has(id))) chime();
    live.current = new Set(ids);
  }, [event.tasks, chime]);
  const fresh = me.badges.filter((b) => !b.seen), badge = fresh[0];
  return <>
    {burst > 0 && <Confetti key={burst} />}
    {badge && <Dialog open onOpenChange={async () => { await markBadgesSeen({ keys: [badge.key] }); refreshMe(); }} title="Ta-da!">
      <div className="grid justify-items-center gap-3 text-center" data-testid="badge-popup"><div className="flex items-end gap-1"><Slot k="img.helper_avatar" alt="" className="h-20"><HelperFace size={76} /></Slot><span className="from-pocket"><BadgeIcon badge={badge} size={104} /></span></div>
        <p className="font-heading text-2xl font-bold">{badge.name}{badge.variant && ` (${badge.variant})`}</p><p>“{badge.line}”</p>
        <Button size="lg" onClick={async () => { await markBadgesSeen({ keys: [badge.key] }); refreshMe(); }}>Put it in my pocket</Button></div>
    </Dialog>}
  </>;
}

function TwistAlert() {
  const { event } = useLive(), path = usePathname(), chime = useSound();
  const [seen, setSeen] = useState<string[] | null>(null);
  useEffect(() => setSeen(JSON.parse(localStorage.getItem("mp_twists") ?? "[]")), []);
  const twist = seen && event.twists.find((w) => !seen.includes(w.id + w.fired_at) && event.tasks.some((t) => t.id === w.task_id && t.status === "live"));
  const id = twist && twist.id;
  useEffect(() => { if (id) chime([440, 330, 440]); }, [id, chime]);
  if (!twist) return null;
  const close = () => { const next = [...seen, twist.id + twist.fired_at]; localStorage.setItem("mp_twists", JSON.stringify(next)); setSeen(next); };
  return <Dialog open onOpenChange={close} title={<span className="text-accent">Gadget Malfunction!</span>}>
    <div className="grid gap-3"><p className="font-heading text-xl font-bold">{twist.title}</p><p className="whitespace-pre-line">{twist.body}</p>
      {twist.bonus_points > 0 && <p className="flex items-center gap-2 font-bold">Fix it to earn <Cakes n={twist.bonus_points} /> extra</p>}
      <Link href={`/task/${twist.task_id}`} onClick={close} className={cn("rounded-control bg-accent px-4 py-3 text-center font-heading font-bold text-white", path === `/task/${twist.task_id}` && "hidden")}>Go to the mission</Link>
      <Button variant="outline" onClick={close}>Got it</Button></div>
  </Dialog>;
}
