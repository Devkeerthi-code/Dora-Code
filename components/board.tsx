"use client";
import { useCallback, useEffect, useState } from "react";
import { BADGES } from "@/lib/badges";
import { cn } from "@/lib/utils";
import { Avatar, Cakes, Icon } from "./icons";
import { useSite, T } from "./site";
import { Card, Field, Select } from "./ui";

export type BoardRow = { rank: number; points: number; name: string; avatar: string; course: string; semester: string; badges: string[]; mine?: boolean };
export type Board = { rows: BoardRow[]; me: BoardRow | null; count: number };
export function useBoard(full: boolean) {
  const [board, set] = useState<Board | null>(null);
  const load = useCallback(async (v = "") => { const r = await fetch(`/api/leaderboard?v=${v}${full ? "&full" : ""}`).catch(() => null); if (r?.ok) set(await r.json()); }, [full]);
  useEffect(() => {
    load();
    const on = (e: Event) => { const { type, v } = (e as CustomEvent).detail; if (["leaderboard", "resync", "site", "hello"].includes(type)) load(v); };
    addEventListener("mp-signal", on);
    return () => removeEventListener("mp-signal", on);
  }, [load]);
  return board;
}
const chips = (keys: string[]) => <span className="flex shrink-0 gap-0.5 max-sm:hidden">{keys.slice(0, 5).map((k) => <Icon key={k} name={BADGES.find((b) => b.key === k)?.icon ?? "star"} size={20} title={BADGES.find((b) => b.key === k)?.name ?? "Badge"} />)}</span>;

export function Podium({ rows }: { rows: BoardRow[] }) {
  const order = [rows[1], rows[0], rows[2]];
  return <ol className="flex items-end justify-center gap-2 sm:gap-5" aria-label="Top three">{order.map((r, i) => r && <li key={r.name + i} className="grid w-28 justify-items-center gap-1 text-center sm:w-40">
    <Avatar value={r.avatar} size={i === 1 ? 76 : 58} /><span className="line-clamp-2 font-bold [overflow-wrap:anywhere]">{r.name}</span><Cakes n={r.points} size={18} />
    <span className={cn("grid w-full place-items-start justify-center rounded-t-control pt-2 font-heading text-3xl font-bold text-[#0F2A3F]", ["h-20 bg-[#C9D6DE]", "h-28 bg-bell", "h-14 bg-[#E0A36B]"][i])}><span className="sr-only">Place </span>{r.rank}</span></li>)}</ol>;
}
export const Row = ({ r }: { r: BoardRow }) => <li className={cn("flex items-center gap-3 rounded-control px-3 py-2", r.mine ? "bg-bell/40" : "odd:bg-soft")}><span className="w-9 font-heading font-bold tabular-nums">{r.rank}</span><Avatar value={r.avatar} size={36} /><span className="min-w-0 flex-1 truncate font-bold">{r.name}</span>{chips(r.badges)}<Cakes n={r.points} size={18} /></li>;

export function Leaderboard() {
  const board = useBoard(true), { toggles } = useSite().settings;
  const [course, setCourse] = useState(""), [semester, setSemester] = useState("");
  if (!toggles.leaderboard_visible) return <Card><T k="leaderboard.hidden" /></Card>;
  if (!board) return <p role="status"><T k="loading" /></p>;
  const rows = board.rows.filter((r) => (!course || r.course === course) && (!semester || r.semester === semester));
  // Inside a filter, places are counted within that group.
  const ranked = rows.map((r) => ({ ...r, rank: course || semester ? rows.findIndex((x) => x.points === r.points) + 1 : r.rank }));
  const top = ranked.slice(0, 10), any = top.some((r) => r.points > 0), mine = ranked.find((r) => r.mine);
  const list = (k: "course" | "semester") => [...new Set(board.rows.map((r) => r[k]).filter(Boolean))].sort();
  return <div className="grid gap-5">
    {toggles.freeze_leaderboard && <p className="rounded-control bg-bell/40 px-4 py-3 text-center font-bold"><T k="leaderboard.frozen" /></p>}
    <div className="grid grid-cols-2 gap-3 sm:max-w-md">
      <Field label="Course">{(f) => <Select {...f} value={course} onChange={(e) => setCourse(e.target.value)}><option value="">All</option>{list("course").map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
      <Field label="Semester">{(f) => <Select {...f} value={semester} onChange={(e) => setSemester(e.target.value)}><option value="">All</option>{list("semester").map((c) => <option key={c}>{c}</option>)}</Select>}</Field></div>
    {any ? <Card><Podium rows={top.slice(0, 3)} /><ol start={4} className="mt-4 grid gap-1">{top.slice(3).map((r, i) => <Row key={i} r={r} />)}</ol></Card> : <Card><T k="leaderboard.empty" /></Card>}
    {mine && <div className="sticky bottom-20 rounded-card border-3 border-primary bg-card p-2 sm:bottom-4" data-testid="my-rank"><p className="px-3 pt-1 font-heading font-bold">You are #{mine.rank}</p><ol><Row r={mine} /></ol></div>}
  </div>;
}
