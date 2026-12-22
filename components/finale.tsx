"use client";
import { useState } from "react";
import { sendFeedback } from "@/actions/extras";
import type { Question } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { useFinale } from "./finale-popup";
import { Icon } from "./icons";
import { useLive } from "./live";
import { T, useSite } from "./site";
import { Bar, Button, buttonVariants, Card, Check, Input, Note, Textarea, useAct } from "./ui";

type Val = string | number | string[] | undefined;
function QuestionInput({ q, v, set }: { q: Question; v: Val; set: (v: Val) => void }) {
  if (q.type === "rating") return <div role="radiogroup" aria-label={q.label} className="flex justify-center gap-1 sm:gap-3">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={v === n} aria-label={`${n} out of 5`} onClick={() => set(n)} className={cn("rounded-control p-1 transition-transform", typeof v === "number" && n <= v ? "scale-110" : "opacity-45 grayscale")}><Icon name="dorayaki" size={52} /></button>)}</div>;
  if (q.type === "single") return <div className="grid gap-2" role="radiogroup" aria-label={q.label}>{q.options!.map((o) => <button key={o} type="button" role="radio" aria-checked={v === o} onClick={() => set(o)} className="min-h-12 rounded-control border-2 border-line px-4 py-2 text-left font-bold aria-checked:border-primary aria-checked:bg-primary aria-checked:text-white">{o}</button>)}</div>;
  if (q.type === "multi") { const list = Array.isArray(v) ? v : []; return <div>{q.options!.map((o) => <Check key={o} label={o} checked={list.includes(o)} onChange={(e) => set(e.target.checked ? [...list, o] : list.filter((x) => x !== o))} />)}</div>; }
  return q.type === "long" ? <Textarea aria-label={q.label} rows={6} maxLength={4000} value={String(v ?? "")} onChange={(e) => set(e.target.value)} /> : <Input aria-label={q.label} maxLength={500} value={String(v ?? "")} onChange={(e) => set(e.target.value)} />;
}
function FeedbackForm() {
  const { questions } = useSite().settings.feedback, { refreshMe } = useLive(), { run, pending, say } = useAct();
  const [i, setI] = useState(0), [answers, setAnswers] = useState<Record<string, Val>>({});
  const q = questions[Math.min(i, questions.length - 1)], last = i >= questions.length - 1, v = q && answers[q.id], empty = v === undefined || v === "" || (Array.isArray(v) && !v.length);
  if (!q) return <Card>There are no questions yet.</Card>;
  return <Card className="mx-auto grid w-full max-w-xl gap-6 p-6"><h1 className="text-center text-3xl"><T k="feedback.heading" /></h1><Bar value={(i + (empty ? 0 : 1)) / questions.length} label="How far through the form you are" />
    <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); if (last) run(() => sendFeedback({ answers }), () => { refreshMe(); }); else setI(i + 1); }}>
      <h2 className="text-center text-xl">{q.label}{!q.required && <span className="font-normal"> (optional)</span>}</h2><QuestionInput key={q.id} q={q} v={v} set={(x) => setAnswers({ ...answers, [q.id]: x })} />{say}
      <div className="flex justify-between gap-3"><Button variant="outline" onClick={() => setI(i - 1)} className={cn(i === 0 && "invisible")}>Back</Button><Button type="submit" variant={last ? "accent" : "primary"} disabled={pending || (q.required && empty)}>{last ? <T k="feedback.button" /> : "Next"}</Button></div>
    </form></Card>;
}

function ShareButtons({ image, url, text }: { image: string; url: string; text: string }) {
  const [note, setNote] = useState("");
  const e = encodeURIComponent, link = "rounded-control border-2 border-line bg-card px-4 py-2 font-bold min-h-11 content-center";
  async function share() {
    try {
      const blob = await (await fetch(image)).blob(), files = [new File([blob], "dora-code.png", { type: "image/png" })];
      if (navigator.canShare?.({ files })) await navigator.share({ files, text: `${text} ${url}` });
      else if (navigator.share) await navigator.share({ text, url });
      else setNote("Use one of the buttons below to share.");
    } catch (x) { if ((x as Error).name !== "AbortError") setNote("Sharing didn't open. Use one of the buttons below."); }
  }
  return <div className="grid gap-3"><Button size="lg" onClick={share}>Share</Button><div className="flex flex-wrap justify-center gap-2">
    <a className={link} target="_blank" rel="noreferrer" href={`https://www.linkedin.com/sharing/share-offsite/?url=${e(url)}`}>LinkedIn</a><a className={link} target="_blank" rel="noreferrer" href={`https://wa.me/?text=${e(`${text} ${url}`)}`}>WhatsApp</a><a className={link} target="_blank" rel="noreferrer" href={`https://twitter.com/intent/tweet?text=${e(text)}&url=${e(url)}`}>X</a>
    <button type="button" className={link} onClick={() => navigator.clipboard.writeText(url).then(() => setNote("Link copied ✓"), () => setNote(url))}>Copy link</button></div>{note && <Note>{note}</Note>}</div>;
}
export type FinaleProps = { base: string; shareId: string | null; cert: { cert_id: string; issued_at: string; linkedIn: string } | null };
export function Finale({ base, shareId, cert }: FinaleProps) {
  const a = useFinale(), [view, setView] = useState<"card" | "certificate">(shareId ? "card" : "certificate");
  if (a.feedback && (!a.card && !a.certificate)) return <div className="grid gap-4">{a.waiting && <Note>One quick step first: tell us how it went, and your surprise opens right after.</Note>}<FeedbackForm /></div>;
  if (view === "card" && shareId) return <section className="mx-auto grid max-w-xl gap-5" data-testid="result-card"><h1 className="text-center text-3xl"><T k="card.heading" /></h1><img src={`/api/card/${shareId}?size=square`} alt="Your Dora-Code result card" width={1080} height={1080} className="w-full rounded-card border-3 border-primary" />
    <div className="flex flex-wrap justify-center gap-2"><a download className={buttonVariants({ variant: "accent" })} href={`/api/card/${shareId}?size=square&download=1`}>Download square</a><a download className={buttonVariants({ variant: "outline" })} href={`/api/card/${shareId}?size=wide&download=1`}>Download for LinkedIn</a></div>
    <ShareButtons image={`/api/card/${shareId}?size=square`} url={`${base}/card/${shareId}`} text="I built my own gadget app at Dora-Code!" />{cert && <Button size="lg" variant="bell" onClick={() => setView("certificate")}>Next: my certificate →</Button>}</section>;
  if (cert) { const src = `/api/certificate/${cert.cert_id}`; return <section className="mx-auto grid max-w-3xl gap-5" data-testid="certificate"><h1 className="text-center text-3xl"><T k="certificate.heading" /></h1><img src={src} alt="Your Dora-Code certificate" width={2000} height={1414} className="w-full rounded-control border-2 border-line" />
    <div className="flex flex-wrap justify-center gap-2"><a download className={buttonVariants({ variant: "accent" })} href={`${src}?format=pdf&download=1`}>Download PDF</a><a download className={buttonVariants({ variant: "outline" })} href={`${src}?download=1`}>Download image</a><a className={buttonVariants({ variant: "primary" })} target="_blank" rel="noreferrer" href={cert.linkedIn}>Add to LinkedIn</a></div>
    <ShareButtons image={src} url={`${base}/verify/${cert.cert_id}`} text="I completed Dora-Code, a hands-on vibe-coding workshop!" />{shareId && <Button variant="ghost" onClick={() => setView("card")}>← Back to my result card</Button>}</section>; }
  return <Card className="text-center text-lg"><T k="finale.waiting" /></Card>;
}
