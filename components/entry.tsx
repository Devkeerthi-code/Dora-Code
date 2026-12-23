"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { completeSetup, requestReset, resetPassword } from "@/actions/account";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { cueNextPage } from "./anim/popups";
import { Avatar, GADGETS } from "./icons";
import { Collar } from "./ring-bell";
import { CelHero } from "./cel-hero";
import { Slot, T, useSite } from "./site";
import { Button, Field, Input, Note, Select, useAct } from "./ui";
import { ImageInput } from "./upload";

export const COURSES = ["CSE", "AI & ML", "ECE", "Cyber Security", "Data Science", "Biotechnology", "Aerospace", "ISE", "EEE", "Mechanical", "Civil", "Chemical"];

/** The big pocket that login and password pages sit in. */
export function PocketPage({ title, children, wide, hero }: { title: ReactNode; children: ReactNode; wide?: boolean; hero?: { images: string[] } }) {
  const name = useSite().settings.event.name;
  const inner = <main className={cn("mx-auto w-full px-3 py-10 sm:py-14", wide ? "max-w-2xl" : "max-w-lg")}>
    {hero && <header className="mb-8 grid justify-items-center gap-2 text-center text-white [text-shadow:0_2px_12px_#0F2A3F99]">
      <p className="max-w-md text-lg font-bold sm:text-xl"><T k="login.tagline" /></p>
      <p className="font-heading text-6xl leading-none font-bold sm:text-7xl">{name}</p></header>}
    <div className="mb-8 flex items-center justify-center gap-5"><Slot k="img.logo_doracode" alt="Dora-Code" className="h-14" /><Slot k="img.logo_accelerate" alt="Accelerate RVCE" className="h-12" /></div>
    {/* The card is the pocket: a collar and bell along its top edge. */}
    <div className={cn("relative grid gap-5 px-6 pt-8 pb-14 text-ink sm:px-12", wide ? "rounded-card border-3 border-primary bg-card sm:px-8" : "pocket pt-16")}>{!wide && <Collar className="collar-top" bell={60} />}<h1 className="text-center text-3xl sm:text-4xl">{title}</h1>{children}</div>
    <p className="mt-6 text-center text-sm"><T k="site.footer" /></p>
  </main>;
  // The welcome page is a sky-blue cel over the organisers' pictures; the other ways in stay on storyboard paper.
  return hero ? <CelHero images={hero.images}>{inner}</CelHero> : <div className="storyboard rounded-none" data-scene="Scene 00">{inner}</div>;
}
export function PasswordInput({ id, value, onChange, autoComplete, ...rest }: { id?: string; value: string; onChange: (v: string) => void; autoComplete: string; "aria-describedby"?: string }) {
  return <Input id={id} type="password" autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}
export function strength(p: string) {
  if (p.length < 8) return 0;
  return Math.min(3, 1 + +(p.length >= 12) + +(/[a-z]/i.test(p) && /\d/.test(p)) + +/[^a-z0-9]/i.test(p));
}
export function NewPassword({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const s = strength(value), label = ["Too short: use at least 8 characters", "Okay. A longer one is safer", "Good", "Strong"][s];
  return <Field label="New password" help="At least 8 characters. A few words you'll remember work well.">{(f) => <>
    <PasswordInput {...f} autoComplete="new-password" value={value} onChange={onChange} />
    {value && <div className="flex items-center gap-2 text-sm" aria-live="polite"><span className="flex gap-1" aria-hidden="true">{[1, 2, 3].map((n) => <span key={n} className={cn("h-2 w-9 rounded-full", s >= n ? ["", "bg-bell", "bg-primary", "bg-[#1c7c4a]"][s] : "bg-line")} />)}</span>{label}</div>}
  </>}</Field>;
}
export function LoginForm() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  async function submit(e: FormEvent) {
    e.preventDefault(); setState({ busy: true });
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (r?.ok) { cueNextPage("welcome"); location.href = d.next; } else setState({ error: d?.error ?? "We couldn't reach the server. Check your internet and try again." });
  }
  return <form onSubmit={submit} className="grid gap-4">
    <Field label={<T k="login.email" />} help={<T k="login.email_help" />}>{(f) => <Input {...f} type="email" autoComplete="username" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
    <Field label={<T k="login.password" />}>{(f) => <PasswordInput {...f} autoComplete="current-password" value={password} onChange={setPassword} />}</Field>
    {state.error && <Note tone="bad">{state.error}</Note>}
    <Button type="submit" size="lg" disabled={state.busy}>{state.busy ? "Opening…" : <T k="login.button" />}</Button>
    <a href="/forgot" className="text-center font-bold text-primary underline"><T k="login.forgot" /></a>
  </form>;
}
export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { run, pending, say } = useAct();
  if (sent) return <Note tone="good"><T k="forgot.sent" /></Note>;
  return <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run(() => requestReset({ email }), () => setSent(true)); }}>
    <p><T k="forgot.body" /></p>
    <Field label={<T k="login.email" />}>{(f) => <Input {...f} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
    {say}<Button type="submit" size="lg" disabled={pending}><T k="forgot.button" /></Button><a href="/login" className="text-center font-bold text-primary underline">Back to login</a>
  </form>;
}
export function ResetForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const { run, pending, say } = useAct();
  return <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run(() => resetPassword({ token, password }), () => { location.href = "/"; }); }}>
    <NewPassword value={password} onChange={setPassword} />{say}<Button type="submit" size="lg" disabled={pending}><T k="reset.button" /></Button>
  </form>;
}

export type Details = Pick<User, "name" | "nickname" | "usn" | "phone" | "course" | "semester" | "avatar">;
export function DetailsFields({ d, set }: { d: Details; set: (p: Partial<Details>) => void }) {
  const text = (k: "name" | "nickname" | "usn" | "phone", label: string, help?: ReactNode, more = {}) =>
    <Field label={label} help={help}>{(f) => <Input {...f} value={d[k]} onChange={(e) => set({ [k]: e.target.value })} {...more} />}</Field>;
  const courses = d.course && !COURSES.includes(d.course) ? [d.course, ...COURSES] : COURSES;
  const terms = ["1", "2", "3", "4", "5", "6", "7", "8"], semesters = d.semester && !terms.includes(d.semester) ? [d.semester, ...terms] : terms;
  return <>
    <div className="grid gap-4 sm:grid-cols-2">
      {text("name", "Full name", <T k="profile.name_help" />, { required: true, autoComplete: "name" })}
      {text("nickname", "Nickname", "Shown on the big screen in the hall.", { maxLength: 24 })}
      {text("usn", "USN", "Leave it empty if you don't have one yet.")}
      {text("phone", "Phone number", undefined, { type: "tel", autoComplete: "tel" })}
      <Field label="Course">{(f) => <Select {...f} required value={d.course} onChange={(e) => set({ course: e.target.value })}><option value="">Pick one</option>{courses.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
      <Field label="Semester">{(f) => <Select {...f} required value={d.semester} onChange={(e) => set({ semester: e.target.value })}><option value="">Pick one</option>{semesters.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
    </div>
    <fieldset className="grid gap-3"><legend className="mb-2 font-bold">Your avatar</legend>
      <div className="flex flex-wrap gap-2">{GADGETS.map((g) => <button type="button" key={g} aria-label={`${g} avatar`} aria-pressed={d.avatar === `gadget:${g}`} onClick={() => set({ avatar: `gadget:${g}` })}
        className="rounded-full border-3 border-transparent p-0.5 aria-pressed:border-accent"><Avatar value={`gadget:${g}`} size={46} /></button>)}</div>
      <details><summary className="py-2 font-bold text-primary">Or use your own photo</summary><ImageInput kind="avatar" value={d.avatar.startsWith("file:") ? d.avatar : ""} onChange={(avatar) => set({ avatar })} label="Choose a photo" /></details>
    </fieldset>
  </>;
}
export function SetupForm({ initial }: { initial: Details }) {
  const [d, setD] = useState(initial), [password, setPassword] = useState("");
  const { run, pending, say } = useAct();
  return <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); run(() => completeSetup({ ...d, password }), () => { location.href = "/"; }); }}>
    <p className="text-center"><T k="setup.body" /></p>
    <DetailsFields d={d} set={(p) => setD({ ...d, ...p })} />
    <NewPassword value={password} onChange={setPassword} />
    {say}<Button type="submit" size="lg" disabled={pending}>{pending ? "Saving…" : <T k="setup.button" />}</Button>
  </form>;
}
