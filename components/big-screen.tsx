"use client";
import { useEffect, useRef, useState } from "react";
import type { ScreenData } from "@/lib/screen";
import { clock, remainingMs } from "@/lib/time";
import { cn } from "@/lib/utils";
import { SpeechList } from "./dashboard";
import { Avatar, Cakes, Icon } from "./icons";
import { useSignals, useTick } from "./live";
import { Slot, T } from "./site";

export function BigScreen({ initial }: { initial: ScreenData }) {
  const [d, setD] = useState(initial), offset = useRef(initial.now - Date.now());
  useTick();
  const load = async () => { const r = await fetch("/api/public/screen", { cache: "no-store" }).catch(() => null); if (r?.ok) { const s = (await r.json()) as ScreenData; offset.current = s.now - Date.now(); setD(s); } };
  useSignals(() => { load(); });
  // One hall screen may ask every 5 seconds; it also keeps the submission count and leaderboard moving.
  useEffect(() => { const t = setInterval(load, 5000); return () => clearInterval(t); }, []);
  const left = d.task ? remainingMs({ ...d.task, status: "live" }, Date.now() + offset.current) : 0;
  return <main className="grid min-h-dvh grid-rows-[auto_1fr_auto] gap-6 p-6 lg:p-10">
    <header className="flex items-center gap-5"><Slot k="img.logo_doracode" alt="Dora-Code" className="h-16"><Icon name="bell" size={64} /></Slot><p className="font-heading text-3xl font-bold lg:text-5xl"><T k="site.name" /></p>{d.code && <p className="ml-auto rounded-card border-3 border-[#0F2A3F] bg-bell px-6 py-2 text-xl font-bold text-[#0F2A3F]">Check-in code <span className="ml-3 font-heading text-5xl tracking-widest tabular-nums">{d.code}</span></p>}<Slot k="img.logo_accelerate" alt="Accelerate RVCE" className="h-14" /></header>
    <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
      <section className="pocket grid content-center justify-items-center gap-5 px-8 py-10 text-center">{d.task ? <><h1 className="text-4xl lg:text-6xl">{d.task.title}</h1><p role="timer" suppressHydrationWarning className={cn("font-heading text-8xl leading-none font-bold tabular-nums lg:text-[11rem]", left < 120_000 && "text-accent")}>{clock(left)}</p>{d.task.paused_at && <p className="text-3xl font-bold">Timer paused</p>}<p className="text-3xl font-bold"><span className="text-primary">{d.submitted}</span> of {d.students} submitted</p>{d.twist && <p className="rounded-control bg-accent px-5 py-2 text-2xl font-bold text-white">Gadget Malfunction: {d.twist}</p>}</> : <><Icon name="propeller" size={150} /><h1 className="text-5xl">Next mission coming soon</h1></>}</section>
      <section className="rounded-card border-3 border-primary bg-card p-6"><h2 className="mb-4 text-4xl"><T k="leaderboard.heading" /></h2>{d.frozen && <p className="mb-3 rounded-control bg-bell/50 px-4 py-2 text-xl font-bold"><T k="leaderboard.frozen" /></p>}{d.top.length ? <ol className="grid gap-1.5">{d.top.map((r, i) => <li key={i} className={cn("flex items-center gap-4 rounded-control px-3 py-1.5 text-2xl font-bold", i < 3 ? "bg-bell/40" : "odd:bg-soft")}><span className="w-9 font-heading tabular-nums">{r.rank}</span><Avatar value={r.avatar} size={44} /><span className="flex-1 truncate">{r.name}</span><Cakes n={r.points} size={28} /></li>)}</ol> : <p className="text-2xl"><T k="leaderboard.empty" /></p>}</section></div>
    <footer className="flex flex-wrap items-center gap-6 text-2xl font-bold">{d.announcement && <div className="flex-1"><SpeechList items={[{ id: d.announcement, body: d.announcement }]} /></div>}<p className="ml-auto">{d.stuck} waiting for help</p></footer></main>;
}
