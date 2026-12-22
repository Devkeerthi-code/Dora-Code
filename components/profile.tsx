"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { changePassword, saveProfile } from "@/actions/account";
import { when } from "@/lib/utils";
import { BadgeIcon } from "./badge";
import { DetailsFields, NewPassword, PasswordInput, type Details } from "./entry";
import { Cakes } from "./icons";
import { useLive } from "./live";
import { T, useSite } from "./site";
import { Button, Card, Check, Field, useAct } from "./ui";

export function Profile({ email, initial, badges, history }: { email: string; initial: Details; badges: { key: string; name: string; icon: string; image: string; how: string; variant: string | null }[]; history: { id: number; points: number; reason: string; created_at: string }[] }) {
  const [d, setD] = useState(initial), save = useAct(), pw = useAct(), router = useRouter(), { me } = useLive(), { toggles } = useSite().settings;
  const [current, setCurrent] = useState(""), [next, setNext] = useState(""), [sound, setSound] = useState(false);
  useEffect(() => setSound(localStorage.getItem("mp_sound") === "on"), []);
  useEffect(() => router.refresh(), [me.total, me.badges.length, router]);
  return <div className="grid grid-cols-1 gap-6"><h1 className="text-3xl sm:text-4xl"><T k="profile.heading" /></h1>
    <section className="pocket px-5 pt-7 pb-16 sm:px-12"><h2 className="text-2xl"><T k="badges.heading" /></h2><ul className="mt-4 grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-5">{badges.map((b) => <li key={b.key} className="grid content-start justify-items-center gap-1 text-center text-sm" data-earned={b.variant !== null}><BadgeIcon badge={{ ...b, variant: b.variant ?? "" }} locked={b.variant === null} size={66} /><span className="font-bold">{b.variant === null ? "???" : b.name}</span><span>{b.how}</span></li>)}</ul></section>
    <Card><form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); save.run(() => saveProfile(d), () => { router.refresh(); return "Saved ✓"; }); }}><div><h2 className="text-2xl">My details</h2><p>You log in with {email}</p></div><DetailsFields d={d} set={(p) => setD({ ...d, ...p })} />{save.say}<Button type="submit" disabled={save.pending}>Save my details</Button></form></Card>
    <div className="grid gap-6 md:grid-cols-2 md:items-start"><Card><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); pw.run(() => changePassword({ current, password: next }), () => { setCurrent(""); setNext(""); return "Your password is changed ✓"; }); }}><h2 className="text-2xl">Change password</h2><Field label="Current password">{(f) => <PasswordInput {...f} autoComplete="current-password" value={current} onChange={setCurrent} />}</Field><NewPassword value={next} onChange={setNext} />{pw.say}<Button type="submit" disabled={pw.pending}>Change password</Button></form>
      {toggles.sound_effects && <Check className="mt-4" label="Play sounds when missions open and Doracakes arrive" checked={sound} onChange={(e) => { localStorage.setItem("mp_sound", e.target.checked ? "on" : "off"); setSound(e.target.checked); }} />}</Card>
      <Card><h2 className="mb-3 text-2xl"><T k="profile.history" /></h2>{history.length ? <ul className="grid max-h-[28rem] gap-1 overflow-auto">{history.map((h) => <li key={h.id} className="flex items-center gap-3 border-b border-line py-2"><span className="min-w-0 flex-1">{h.reason}<span className="block text-sm text-muted" suppressHydrationWarning>{when(h.created_at)}</span></span><Cakes n={h.points} size={18} /></li>)}</ul> : <p><T k="profile.history_empty" /></p>}</Card></div>
  </div>;
}
