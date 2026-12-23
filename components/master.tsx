"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import * as ms from "@/actions/master";
import { saveContent } from "@/actions/site";
import type { ContentKey } from "@/lib/content";
import { BG_PAGE_NAMES, BG_PAGES, FONTS, PATTERNS, QUESTION_TYPES, SECTION_TYPES, type Question, type Section, type Settings } from "@/lib/settings";
import type { Role } from "@/lib/types";
import { cn, imageUrl, when } from "@/lib/utils";
import { BadgeIcon } from "./badge";
import { GADGETS, Icon } from "./icons";
import { Sortable } from "./operator-tasks";
import { ActButton, Button, Card, Check, Dialog, Field, Input, Note, Select, Textarea, useAct } from "./ui";
import { ImageInput } from "./upload";

function useSave<K extends Parameters<typeof ms.saveSetting>[0]["key"]>(key: K, initial: Settings[K]) {
  const [d, setD] = useState<Settings[K]>(initial), { run, pending, say } = useAct(), router = useRouter();
  const save = () => run(() => ms.saveSetting({ key, value: d }), () => { router.refresh(); return "Saved. It's live for everyone ✓"; });
  return { d, setD, bar: <div className="flex flex-wrap items-center gap-3"><Button size="lg" disabled={pending} onClick={save}>{pending ? "Saving…" : "Save and publish"}</Button>{say}</div> };
}

function contrast(a: string, b: string) {
  const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const COLOURS = [["primary", "Main colour"], ["accent", "Accent"], ["bell", "Bell gold"], ["door", "Door pink"], ["background", "Background"], ["card", "Card"], ["text", "Text"]] as const;
/** A short list of uploaded pictures with add and remove. Only the organisers' own uploads. */
function PictureList({ legend, help, name, max, list, onChange, round }: { legend: string; help: string; name: string; max: number; list: string[]; onChange: (l: string[]) => void; round?: boolean }) {
  return <fieldset className="grid gap-2"><legend className="font-bold">{legend}</legend>
    <p className="text-sm text-muted">{help} Use only pictures you have the right to use. Up to {max}.</p>
    {list.length > 0 && <ul className="flex flex-wrap gap-2">{list.map((ref, i) => <li key={ref} className="grid justify-items-center gap-1">
      <img src={imageUrl(ref)} alt={`${name} ${i + 1}`} className={cn("h-20 border-2 border-line", round ? "w-20 rounded-full object-contain" : "w-32 rounded-control object-cover")} />
      <Button size="sm" variant="ghost" onClick={() => onChange(list.filter((x) => x !== ref))}>Remove</Button></li>)}</ul>}
    {list.length < max && <ImageInput kind="asset" value="" label="Add a picture" onChange={(ref) => ref && onChange([...list, ref])} />}
  </fieldset>;
}
export function ThemeEditor({ initial }: { initial: Settings["theme"] }) {
  const { d, setD, bar } = useSave("theme", initial), set = (p: Partial<typeof d>) => setD({ ...d, ...p });
  const hard = [contrast(d.text, d.card) < 4.5 && "text on cards", contrast(d.text, d.background) < 4.5 && "text on the background", contrast("#FFFFFF", d.primary) < 4.5 && "white text on main buttons", contrast("#FFFFFF", d.accent) < 4.5 && "white text on accent buttons"].filter(Boolean);
  const vars = { "--primary": d.primary, "--accent": d.accent, "--bell": d.bell, "--door": d.door, "--background": d.background, "--card": d.card, "--ink": d.text, "--radius": `${d.radius}px`, "--heading-font": `"${d.heading_font}"`, "--body-font": `"${d.body_font}"`, background: d.background, color: d.text, fontFamily: `"${d.body_font}"` } as CSSProperties;
  const fontsFor = (t: typeof d) => [...new Set([t.heading_font, t.body_font])].map((f) => `family=${f.replaceAll(" ", "+")}:wght@400;700`).join("&");
  // The page already loads the saved fonts, so the preview adds a link only for a newly picked font (never in the server's HTML).
  const fonts = fontsFor(d), extraFonts = fonts !== fontsFor(initial);
  return <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
    <Card className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{COLOURS.map(([k, label]) => <label key={k} className="grid gap-1 text-sm font-bold">{label}<input type="color" className="h-11 w-full" value={d[k]} onChange={(e) => set({ [k]: e.target.value.toUpperCase() })} /></label>)}</div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["heading_font", "body_font"] as const).map((k) => <Field key={k} label={k === "heading_font" ? "Heading font" : "Reading font"}>{(f) => <Select {...f} value={d[k]} onChange={(e) => set({ [k]: e.target.value as "Nunito" })}>{FONTS.map((x) => <option key={x}>{x}</option>)}</Select>}</Field>)}
        <Field label={`Round corners: ${d.radius}`}>{(f) => <input {...f} type="range" min={0} max={40} value={d.radius} onChange={(e) => set({ radius: Number(e.target.value) })} />}</Field>
        <Field label="Background pattern">{(f) => <Select {...f} value={d.pattern} onChange={(e) => set({ pattern: e.target.value as "dots" })}>{PATTERNS.map((x) => <option key={x}>{x}</option>)}</Select>}</Field>
      </div>
      <PictureList legend="Welcome page pictures" help="Shown behind the login page as blue pencil sketches, one after another. The first one is also the faint sketch behind every page." name="Welcome picture"
        max={6} list={d.hero_images} onChange={(hero_images) => set({ hero_images })} />
      <fieldset className="grid gap-2"><legend className="font-bold">Page backgrounds</legend>
        <p className="text-sm text-muted">Each page can have its own picture, filling the whole page behind everything, with the small dots on top. Pages without one use the pattern above. Use only pictures you have the right to use.</p>
        <ul className="grid gap-3 sm:grid-cols-2">{BG_PAGES.map((p) => <li key={p} className="grid content-start gap-1 rounded-control border-2 border-line p-2">
          <span className="font-bold">{BG_PAGE_NAMES[p]}</span>
          <ImageInput kind="asset" value={d.backgrounds[p] ?? ""} label={`Background for ${BG_PAGE_NAMES[p]}`} onChange={(ref) => ref && set({ backgrounds: { ...d.backgrounds, [p]: ref } })} />
          {d.backgrounds[p] && <Button size="sm" variant="ghost" className="justify-self-start" onClick={() => set({ backgrounds: Object.fromEntries(Object.entries(d.backgrounds).filter(([k]) => k !== p)) })}>Remove</Button>}
        </li>)}</ul>
      </fieldset>
      <PictureList legend="Announcement characters" help="Each announcement pops up with one of these characters saying it. Round pictures look best." name="Character" round
        max={8} list={d.speakers} onChange={(speakers) => set({ speakers })} />
      {hard.length > 0 && <Note tone="warn">Hard to read: {hard.join(", ")}. Try a darker or lighter shade.</Note>}{bar}
    </Card>
    <section aria-label="Live preview" style={vars} className="grid gap-4 rounded-card border-2 border-line p-5" data-testid="theme-preview">
      {extraFonts && <link rel="stylesheet" precedence="default" href={`https://fonts.googleapis.com/css2?${fonts}&display=swap`} />}
      <h2 className="text-3xl">Hi, Nobita!</h2>
      <p className="flex gap-2 rounded-control border-2 border-[#0F2A3F] bg-bell px-4 py-3 font-bold text-[#0F2A3F]"><Icon name="bell" size={26} />Lunch is at 1 o&apos;clock.</p>
      <div className="pocket grid justify-items-center gap-3 px-8 pt-8 pb-14 text-center"><h3 className="text-2xl">The 4D Pocket Blueprint</h3><p>Every gadget starts as a blueprint.</p><Button variant="accent">Open mission</Button></div>
      <Card>A plain card. <Button size="sm">A button</Button></Card>
    </section></div>;
}

const SECTION_NAMES: Record<Section["type"], string> = { hero: "Welcome", announcement: "Announcements", tasks: "Missions", leaderboard: "Leaderboard widget", timeline: "Timeline widget", text: "Your own text", image: "Image banner" };
export function SectionsEditor({ initial }: { initial: Settings["sections"] }) {
  const { d, setD, bar } = useSave("sections", initial);
  return <div className="grid gap-5"><div className="grid gap-5 lg:grid-cols-2 lg:items-start">{(["dashboard", "login"] as const).map((page) => {
    const list = d[page], put = (next: Section[]) => setD({ ...d, [page]: next }), edit = (id: string, p: Partial<Section>) => put(list.map((s) => (s.id === id ? { ...s, ...p } : s)));
    return <Card key={page} className="grid gap-3"><h2 className="text-xl">{page === "dashboard" ? "Student home page" : "Login page, below the form"}</h2>
      <Sortable items={list} save={(ids) => put(ids.map((id) => list.find((s) => s.id === id)!))} render={(s, handle) => <div className="grid gap-2 rounded-control bg-soft p-3">
        <div className="flex flex-wrap items-center gap-2">{handle}<strong className="flex-1">{SECTION_NAMES[s.type]}</strong><Check label="Show" checked={s.visible} onChange={(e) => edit(s.id, { visible: e.target.checked })} />{["text", "image"].includes(s.type) && <Button size="sm" variant="ghost" onClick={() => put(list.filter((x) => x.id !== s.id))}>Remove</Button>}</div>
        {s.type === "text" && <Textarea aria-label="Text" placeholder="Markdown works here: **bold**, lists, links" value={s.text ?? ""} onChange={(e) => edit(s.id, { text: e.target.value })} />}
        {s.type === "image" && <><ImageInput kind="asset" value={s.image ?? ""} onChange={(image) => edit(s.id, { image })} /><Input aria-label="Describe the image" placeholder="Describe the image, for people who can't see it" value={s.alt ?? ""} onChange={(e) => edit(s.id, { alt: e.target.value })} /></>}</div>} />
      <div className="flex flex-wrap gap-2">{SECTION_TYPES.filter((t) => ["text", "image"].includes(t) || (page === "dashboard" && !list.some((s) => s.type === t))).map((t) => <Button key={t} size="sm" variant="outline" onClick={() => put([...list, { id: `${t}-${Date.now().toString(36)}`, type: t, visible: true }])}>Add {SECTION_NAMES[t].toLowerCase()}</Button>)}</div></Card>;
  })}</div>{bar}</div>;
}

const TOGGLES: [keyof Settings["toggles"], string][] = [["leaderboard_visible", "Show the leaderboard"], ["real_names", "Show full names on the leaderboard (off: nicknames only)"], ["ai_grading", "AI grading"], ["allow_resubmission", "Let students submit again until the timer ends"], ["sound_effects", "Allow sound effects (each student still turns them on)"], ["feedback_required", "Ask for feedback before the result card and certificate"], ["rank_on_card", "Print the final place on result cards"]];
export function SettingsEditor({ toggles, checkin }: { toggles: Settings["toggles"]; checkin: Settings["checkin"] }) {
  const t = useSave("toggles", toggles), c = useSave("checkin", checkin);
  return <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
    <Card className="grid gap-2">{TOGGLES.map(([k, label]) => <Check key={k} label={label} checked={t.d[k] as boolean} onChange={(e) => t.setD({ ...t.d, [k]: e.target.checked })} />)}
      <Field label="Doracakes each Ask Doraemon answer costs" help="0 means help is always free. That's what we recommend.">{(f) => <Input {...f} type="number" min={0} max={50} className="max-w-32" value={t.d.hint_cost} onChange={(e) => t.setD({ ...t.d, hint_cost: Number(e.target.value) })} />}</Field>{t.bar}</Card>
    <Card className="grid gap-3"><h2 className="text-xl">Check-in bonus</h2><Field label="Doracakes for checking in">{(f) => <Input {...f} type="number" min={0} max={100} className="max-w-32" value={c.d.bonus} onChange={(e) => c.setD({ ...c.d, bonus: Number(e.target.value) })} />}</Field>{c.bar}</Card></div>;
}

const QUESTION_NAMES = { rating: "Rating, 1 to 5 dorayaki", single: "Pick one", multi: "Pick any", short: "Short text", long: "Long text" };
export function QuestionsEditor({ initial }: { initial: Settings["feedback"] }) {
  const { d, setD, bar } = useSave("feedback", initial), put = (questions: Question[]) => setD({ questions }), edit = (id: string, p: Partial<Question>) => put(d.questions.map((q) => (q.id === id ? { ...q, ...p } : q)));
  const choice = (t: string) => ["single", "multi"].includes(t);
  return <div className="grid gap-4"><Sortable items={d.questions} save={(ids) => put(ids.map((id) => d.questions.find((q) => q.id === id)!))} render={(q, handle) => <Card className="grid gap-2"><div className="flex flex-wrap items-center gap-2">{handle}<Input aria-label="Question" className="flex-1 basis-60" value={q.label} onChange={(e) => edit(q.id, { label: e.target.value })} />
      <Select aria-label="Type" className="w-auto" value={q.type} onChange={(e) => edit(q.id, { type: e.target.value as Question["type"], options: choice(e.target.value) ? q.options ?? ["Yes", "No"] : undefined })}>{QUESTION_TYPES.map((t) => <option key={t} value={t}>{QUESTION_NAMES[t]}</option>)}</Select>
      <Check label="Required" checked={q.required} onChange={(e) => edit(q.id, { required: e.target.checked })} /><Button size="sm" variant="ghost" onClick={() => put(d.questions.filter((x) => x.id !== q.id))}>Remove</Button></div>
      {choice(q.type) && <Textarea aria-label="Options, one per line" rows={3} value={(q.options ?? []).join("\n")} onChange={(e) => edit(q.id, { options: e.target.value.split("\n") })} />}</Card>} />
    <div><Button variant="outline" onClick={() => put([...d.questions, { id: `q${Date.now().toString(36)}`, type: "short", label: "New question", required: false }])}>Add a question</Button></div>{bar}</div>;
}

export function CertificateEditor({ initial }: { initial: Settings["certificate"] }) {
  const { d, setD, bar } = useSave("certificate", initial), [src, setSrc] = useState(""), [excellent, setExcellent] = useState(false), set = (p: Partial<typeof d>) => setD({ ...d, ...p });
  useEffect(() => {
    const c = new AbortController(), t = setTimeout(async () => {
      const r = await fetch(`/api/certificate-preview${excellent ? "?excellent" : ""}`, { method: "POST", body: JSON.stringify(d), signal: c.signal }).catch(() => null);
      if (r?.ok) setSrc(URL.createObjectURL(await r.blob()));
    }, 700);
    return () => { clearTimeout(t); c.abort(); };
  }, [d, excellent]);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  const text = (k: "event_title" | "organisation" | "heading" | "excellence_heading" | "intro" | "body" | "skills", label: string) => <Field label={label}>{(f) => <Input {...f} value={d[k]} onChange={(e) => set({ [k]: e.target.value })} />}</Field>;
  const sign = (i: number, p: Partial<(typeof d.signatories)[number]>) => set({ signatories: d.signatories.map((s, n) => (n === i ? { ...s, ...p } : s)) });
  return <div className="grid gap-5 lg:grid-cols-2 lg:items-start"><Card className="grid gap-3">{text("event_title", "Event name")}{text("organisation", "Organisation")}{text("heading", "Heading")}{text("excellence_heading", "Heading for the top places")}
      <Field label="How many top places get it" help="0 switches it off.">{(f) => <Input {...f} type="number" min={0} max={50} value={d.excellence_top} onChange={(e) => set({ excellence_top: Number(e.target.value) })} />}</Field>{text("intro", "Line above the name")}{text("body", "Text below the name")}{text("skills", "Skills covered")}
      <div className="grid grid-cols-2 gap-3">{(["border", "highlight"] as const).map((k) => <label key={k} className="grid gap-1 font-bold">{k === "border" ? "Border colour" : "Highlight colour"}<input type="color" className="h-11 w-full" value={d[k]} onChange={(e) => set({ [k]: e.target.value.toUpperCase() })} /></label>)}</div>
      {d.signatories.map((s, i) => <fieldset key={i} className="grid gap-2 rounded-control bg-soft p-3"><legend className="font-bold">Signature {i + 1}</legend><Input aria-label="Name" placeholder="Name" value={s.name} onChange={(e) => sign(i, { name: e.target.value })} /><Input aria-label="Role" placeholder="Role" value={s.role} onChange={(e) => sign(i, { role: e.target.value })} /><ImageInput kind="asset" label="Signature image" value={s.image} onChange={(image) => sign(i, { image })} /><Button size="sm" variant="ghost" onClick={() => set({ signatories: d.signatories.filter((_, n) => n !== i) })}>Remove</Button></fieldset>)}
      {d.signatories.length < 3 && <Button variant="outline" onClick={() => set({ signatories: [...d.signatories, { name: "", role: "", image: "" }] })}>Add a signature</Button>}<p className="text-sm">Logos come from the Images page.</p>{bar}</Card>
    <div className="grid gap-3 lg:sticky lg:top-4"><h2 className="text-xl">Live preview</h2>{src ? <img src={src} alt="Certificate preview" className="w-full rounded-control border-2 border-line" /> : <p role="status">Drawing the preview…</p>}<Check label="Show the version for the top places" checked={excellent} onChange={(e) => setExcellent(e.target.checked)} /></div></div>;
}

export function AssetsLibrary({ assets, slots }: { assets: { id: string; name: string }[]; slots: { key: ContentKey; label: string; value: string }[] }) {
  const router = useRouter(), { run, say } = useAct(), put = (key: ContentKey, value: string) => run(() => saveContent({ key, value }), () => { router.refresh(); return "Saved ✓"; });
  return <div className="grid gap-5"><Note>Upload only artwork you have the right to use.</Note>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{slots.map((s) => <Card key={s.key} className="grid content-start gap-2"><h2 className="text-lg">{s.label}</h2><ImageInput kind="asset" value={s.value} onChange={(v) => put(s.key, v)} label={s.label} />
      <Select aria-label={`Pick ${s.label} from the library`} value={s.value} onChange={(e) => put(s.key, e.target.value)}><option value="">Placeholder drawing</option>{assets.map((a) => <option key={a.id} value={`file:${a.id}`}>{a.name || a.id.slice(0, 8)}</option>)}</Select></Card>)}</div>{say}
    <h2 className="text-xl">Library</h2><Card><ImageInput kind="asset" value="" onChange={() => router.refresh()} label="Add a picture to the library" /></Card>
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{assets.map((a) => <li key={a.id} className="grid content-start gap-1 rounded-control border-2 border-line bg-card p-2 text-sm"><img src={imageUrl(`file:${a.id}`)} alt={a.name} loading="lazy" className="h-28 w-full object-contain" /><span className="truncate">{a.name}</span><ActButton size="sm" variant="ghost" confirm={`Delete “${a.name}”?`} act={() => ms.deleteAsset({ id: a.id })} done={() => { router.refresh(); return undefined; }}>Delete</ActButton></li>)}</ul></div>;
}

type B = { key: string; name: string; line: string; how: string; icon: string; image: string; automatic: boolean };
export function BadgesEditor({ badges }: { badges: B[] }) {
  const [d, setD] = useState<(B & { isNew: boolean }) | null>(null), { run, pending, say } = useAct(), router = useRouter(), set = (p: Partial<B>) => setD((x) => x && { ...x, ...p });
  return <><div><Button onClick={() => setD({ key: "", name: "", line: "", how: "", icon: "star", image: "", automatic: false, isNew: true })}>New badge</Button></div>
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{badges.map((b) => <li key={b.key}><Card className="flex items-center gap-3"><BadgeIcon badge={b} size={60} /><span className="flex-1"><strong>{b.name}</strong><span className="block text-sm">{b.how}</span><span className="text-sm text-muted">{b.automatic ? "Earned automatically" : "Given by operators"}</span></span><Button size="sm" variant="outline" onClick={() => setD({ ...b, isNew: false })}>Edit</Button></Card></li>)}</ul>
    <Dialog open={!!d} onOpenChange={() => setD(null)} title={d?.isNew ? "New badge" : "Edit badge"}>{d && <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); run(() => ms.saveBadge({ key: d.key, isNew: d.isNew, name: d.name, line: d.line, how: d.how, icon: d.icon, image: d.image }), () => { setD(null); router.refresh(); return undefined; }); }}>
      {d.isNew && <Field label="Badge id" help="Small letters and dashes, for example team-spirit.">{(f) => <Input {...f} required value={d.key} onChange={(e) => set({ key: e.target.value })} />}</Field>}
      {([["name", "Name"], ["how", "How to earn it"], ["line", "What Doraemon says"]] as const).map(([k, l]) => <Field key={k} label={l}>{(f) => <Input {...f} value={d[k]} onChange={(e) => set({ [k]: e.target.value })} />}</Field>)}
      <div className="flex flex-wrap gap-1">{GADGETS.map((g) => <button key={g} type="button" aria-label={g} aria-pressed={d.icon === g} onClick={() => set({ icon: g })} className="rounded-control border-2 border-transparent p-1 aria-pressed:border-accent"><Icon name={g} size={36} /></button>)}</div>
      <p className="font-bold">Or your own art</p><ImageInput kind="asset" value={d.image} onChange={(image) => set({ image })} />{d.image && <Button size="sm" variant="ghost" onClick={() => set({ image: "" })}>Use the drawing instead</Button>}{say}<Button type="submit" disabled={pending}>Save badge</Button></form>}</Dialog></>;
}

export type Account = { id: string; email: string; name: string; nickname: string; usn: string; phone: string; course: string; semester: string; role: Role; is_volunteer: boolean; active: boolean; must_change_password: boolean; mentor_id: string | null };
const PERSON = [["name", "Name"], ["nickname", "Nickname"], ["email", "Login email"], ["usn", "USN"], ["phone", "Phone"], ["course", "Course"], ["semester", "Semester"]] as const;
export function UsersTable({ users, mentors }: { users: Account[]; mentors: { id: string; name: string }[] }) {
  const [d, setD] = useState<Account | null>(null), { run, pending, say } = useAct(), router = useRouter(), set = (p: Partial<Account>) => setD((x) => x && { ...x, ...p });
  return <><div className="overflow-x-auto rounded-card border-2 border-line bg-card"><table className="w-full min-w-[640px] text-left"><thead className="bg-soft"><tr><th className="p-3">Name</th><th>USN</th><th>Course</th><th>Role</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{users.map((u) => <tr key={u.id} className="border-t border-line"><td className="p-3"><strong>{u.name || "No name yet"}</strong><span className="block text-sm text-muted">{u.email}</span></td><td>{u.usn}</td><td>{u.course} {u.semester}</td><td>{u.role}{u.is_volunteer && ", volunteer"}{!u.active && ", switched off"}{u.must_change_password && <span className="block text-sm">Hasn&apos;t set up yet</span>}</td>
      <td className="p-2"><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setD(u)}>Edit</Button>{u.role === "student" && <ActButton size="sm" variant="ghost" confirm={`${u.name || u.email} goes back to the starter password and must choose a new one at the next login.`} act={() => ms.resetToDefault({ id: u.id })} done={() => { router.refresh(); return "Reset ✓"; }}>Reset password</ActButton>}</div></td></tr>)}</tbody></table></div>
    <Dialog open={!!d} onOpenChange={() => setD(null)} title="Edit person">{d && <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); run(() => ms.saveUser(d), () => { setD(null); router.refresh(); return undefined; }); }}>
      {PERSON.map(([k, l]) => <Field key={k} label={l}>{(f) => <Input {...f} value={d[k]} onChange={(e) => set({ [k]: e.target.value })} />}</Field>)}
      <Field label="Role">{(f) => <Select {...f} value={d.role} onChange={(e) => set({ role: e.target.value as Role })}><option value="student">Student</option><option value="mentor">Mentor</option><option value="operator">Operator</option><option value="master">Master operator</option></Select>}</Field>
      {d.role === "student" && <Field label="Mentor" help="Leave on “Share out” and the student goes to the mentor with the fewest students.">{(f) => <Select {...f} value={d.mentor_id ?? ""} onChange={(e) => set({ mentor_id: e.target.value || null })}><option value="">Share out automatically</option>{mentors.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>}</Field>}
      <Check label="Volunteer: can answer the help queue" checked={d.is_volunteer} onChange={(e) => set({ is_volunteer: e.target.checked })} /><Check label="Account is switched on" checked={d.active} onChange={(e) => set({ active: e.target.checked })} />{say}<Button type="submit" disabled={pending}>Save</Button></form>}</Dialog></>;
}

export function Versions({ list }: { list: { id: number; label: string; who: string | null; created_at: string }[] }) {
  const [label, setLabel] = useState(""), { run, pending, say } = useAct(), router = useRouter();
  return <div className="grid gap-4"><form className="flex max-w-xl flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(() => ms.saveVersion({ label }), () => { setLabel(""); router.refresh(); return "Saved ✓"; }); }}><Input aria-label="Version name" className="flex-1 basis-60" placeholder="Name this version, for example “Before event day”" value={label} onChange={(e) => setLabel(e.target.value)} /><Button type="submit" disabled={pending}>Save version</Button></form>{say}
    <ul className="grid gap-2">{list.map((v) => <li key={v.id}><Card className="flex flex-wrap items-center gap-3"><span className="flex-1"><strong>{v.label}</strong><span className="block text-sm" suppressHydrationWarning>{when(v.created_at)}{v.who && ` by ${v.who}`}</span></span><ActButton variant="outline" confirm={`The look and words go back to “${v.label}”. The current ones are saved first.`} act={() => ms.restoreVersion({ id: v.id })} done={() => { router.refresh(); return "Restored ✓"; }}>Go back to this</ActButton></Card></li>)}</ul></div>;
}
