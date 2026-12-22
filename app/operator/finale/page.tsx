import { RefreshOn } from "@/components/live";
import { FinaleButton } from "@/components/operator";
import { Bar, Card } from "@/components/ui";
import { pageActor } from "@/lib/auth";
import { sql } from "@/lib/db";
import { freshSettings } from "@/lib/site";
export default async function FinalePanel() {
  await pageActor("operator");
  const [s, [n], res] = await Promise.all([freshSettings(), sql`select (select count(*)::int from users where role='student' and active) students, (select count(*)::int from feedback_responses) feedback, (select count(viewed_at)::int from result_cards) cards, (select count(downloaded_at)::int from result_cards) card_dl, (select count(viewed_at)::int from certificates) certs, (select count(downloaded_at)::int from certificates) cert_dl`, sql`select answers from feedback_responses order by created_at desc`]);
  const f = s.finale, tell = s.toggles.feedback_required ? " Students need to send feedback before it opens." : "";
  return <><RefreshOn types={["finale", "site"]} /><h1 className="text-2xl">Finale</h1><p>Press these in order at the end of the event. Nothing here is visible to students until you do.</p>
    <div className="grid gap-4 md:grid-cols-3"><FinaleButton n={1} name="feedback" on={f.feedback_open} open="Open Feedback Form" close="Close Feedback Form" confirm={`Open the feedback form on all ${n.students} students' screens?`} />
      <FinaleButton n={2} name="cards" on={f.cards_released} open="Release Result Cards" close="Hide Result Cards" confirm={`Release result cards to all ${n.students} students?${tell}`} />
      <FinaleButton n={3} name="certificates" on={f.certificates_released} open="Release Certificates" close="Hide Certificates" confirm={`Release certificates to all ${n.students} students?${tell}`} warning={f.cards_released ? undefined : "Result cards aren't released yet. You can still release certificates first."} /></div>
    <Card className="grid grid-cols-2 gap-4 md:grid-cols-5">{[["Feedback received", `${n.feedback} of ${n.students}`], ["Cards viewed", n.cards], ["Cards downloaded", n.card_dl], ["Certificates viewed", n.certs], ["Certificates downloaded", n.cert_dl]].map(([l, v]) => <p key={l} className="font-bold">{l}<span className="block font-heading text-3xl text-primary">{v}</span></p>)}</Card>
    <section className="grid gap-4"><div className="flex items-center gap-4"><h2 className="text-xl">What students said</h2><a className="font-bold text-primary underline" href="/api/export?what=feedback">Download CSV</a></div>
      {!res.length ? <Card>Answers will appear here as they come in.</Card> : <div className="grid gap-4 md:grid-cols-2">{s.feedback.questions.map((q) => { const all = res.map((r) => r.answers[q.id]).filter((x) => x !== undefined), opts: (string | number)[] = q.type === "rating" ? [5, 4, 3, 2, 1] : q.options ?? [];
        return <Card key={q.id} className="grid content-start gap-2"><h3>{q.label}</h3>{opts.length ? <>{q.type === "rating" && all.length > 0 && <p className="font-bold">Average {(all.reduce((a: number, b: number) => a + b, 0) / all.length).toFixed(1)} of 5</p>}{opts.map((o) => { const c = all.filter((a) => (Array.isArray(a) ? a.includes(o) : a === o)).length; return <div key={o} className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-2 text-sm"><span>{o}</span><Bar value={all.length ? c / all.length : 0} label={String(o)} /><span className="font-bold tabular-nums">{c}</span></div>; })}</> : <ul className="grid max-h-60 gap-1 overflow-auto text-sm">{all.slice(0, 100).map((a, i) => <li key={i} className="rounded-control bg-soft px-3 py-1">{a}</li>)}</ul>}</Card>; })}</div>}</section></>;
}
