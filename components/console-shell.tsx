"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { logout } from "@/actions/account";
import { UndoBar } from "@/components/ui";
export function ConsoleShell({ title, nav, undo = false, children }: { title: string; nav: [string, string][]; undo?: boolean; children: ReactNode }) {
  const path = usePathname();
  return <div className="min-h-dvh"><header className="bg-[#0F2A3F] text-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 px-3 py-2"><span className="font-heading text-xl font-bold">{title}</span>
    <Link href="/" className="ml-auto min-h-11 content-center font-bold underline">Student view</Link><form action={logout}><button className="min-h-11 font-bold underline">Log out</button></form></div>
    <nav aria-label={title} className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-2 pb-2">{nav.map(([href, label]) => <Link key={href} href={href} aria-current={path === href || (href.split("/").length > 2 && path.startsWith(href + "/")) ? "page" : undefined} className="min-h-11 shrink-0 content-center rounded-control px-3 font-bold hover:bg-white/15 aria-[current]:bg-white aria-[current]:text-[#0F2A3F]">{label}</Link>)}</nav></header>
    <main className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-3 py-5">{children}</main>{undo && <UndoBar />}</div>;
}
