"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { HelperFace } from "./icons";
import { BellArt, ringBell } from "./ring-bell";
import { Markdown } from "./markdown";
import { Slot, T, useSite } from "./site";
import { Button, Textarea } from "./ui";

type Msg = { role: "user" | "assistant"; body: string };
const ASK = { hint: "Give me a hint for this mission.", steps: "Show me the steps for this mission.", answer: "Show me the full answer for this mission." };

/** The Ask Doraemon pop-up. draft() supplies what the student has typed so far. */
export function Helper({ taskId = null, draft }: { taskId?: string | null; draft?: () => string }) {
  const [open, setOpen] = useState(false), [msgs, setMsgs] = useState<Msg[] | null>(null), [text, setText] = useState(""), [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null), opener = useRef<HTMLButtonElement>(null);
  const { settings } = useSite(), path = usePathname();
  useEffect(() => { if (open && !msgs) fetch(`/api/doraemon${taskId ? `?task=${taskId}` : ""}`).then((r) => (r.ok ? r.json() : [])).then(setMsgs, () => setMsgs([])); }, [open, msgs, taskId]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, open]);
  useEffect(() => { if (open) box.current?.focus(); }, [open]);
  const close = () => { setOpen(false); opener.current?.focus(); };
  async function ask(level: keyof typeof ASK) {
    const message = text.trim() || ASK[level], before = msgs ?? [];
    setBusy(true); setText("");
    const show = (body: string) => setMsgs([...before, { role: "user", body: message }, { role: "assistant", body }]);
    show("…");
    const r = await fetch("/api/doraemon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task_id: taskId, level, message, draft: draft?.() ?? "" }) }).catch(() => null);
    if (!r?.ok || !r.body) { show((await r?.json().catch(() => null))?.error ?? "I can't reach my pocket right now. Check your internet and ask again."); setBusy(false); return; }
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let all = "";
    try { for (;;) { const { value, done } = await reader.read(); if (done) break; all += value; show(all); } } catch { show(`${all}\n\nThe signal dropped. Ask me again!`); }
    setBusy(false);
  }
  return <>
    {!open && <button ref={opener} type="button" onClick={() => { ringBell(); setOpen(true); }} className="fixed right-3 bottom-20 z-20 flex min-h-14 items-center gap-2 rounded-full border-3 border-[#0F2A3F] bg-bell py-1.5 pr-4 pl-2 font-heading font-bold text-[#0F2A3F] sm:bottom-5"><BellArt size={36} /><T k="helper.button" /></button>}
    {open && <section role="dialog" aria-label="Ask Doraemon" onKeyDown={(e) => e.key === "Escape" && close()} className="spring-up fixed inset-x-0 bottom-0 z-30 mx-auto grid h-[82dvh] max-w-lg grid-rows-[auto_1fr_auto] rounded-t-[28px] border-3 border-b-0 border-primary bg-card sm:right-4 sm:left-auto sm:h-[72dvh] sm:w-[27rem]">
      <header className="flex items-center gap-3 rounded-t-[24px] bg-primary px-4 py-2 text-white"><Slot k="img.helper_avatar" alt="" className="h-14"><HelperFace size={54} /></Slot><h2 className="flex-1 text-xl"><T k="helper.button" /></h2><button type="button" aria-label="Close" onClick={close} className="size-11 rounded-full bg-white/20 text-2xl">×</button></header>
      <div className="overflow-y-auto p-4" aria-live="polite" aria-busy={busy}>
        <p className="mb-3 w-fit max-w-[88%] rounded-2xl rounded-bl-sm bg-soft px-4 py-2"><T k="helper.greeting" />{settings.toggles.hint_cost > 0 && path !== "/" ? ` Each answer costs ${settings.toggles.hint_cost} Doracakes.` : ""}</p>
        {msgs?.map((m, i) => m.role === "user" ? <p key={i} className="mb-3 ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 whitespace-pre-wrap text-white [overflow-wrap:anywhere]">{m.body}</p>
          : <div key={i} data-testid="helper-answer" className="mb-3 w-fit max-w-[94%] rounded-2xl rounded-bl-sm bg-soft px-4 py-1"><Markdown>{m.body}</Markdown></div>)}
        <div ref={end} />
      </div>
      <div className="grid gap-2 border-t-2 border-line p-3"><Textarea ref={box} rows={2} aria-label="Your question" placeholder="Type your question, or paste an error message" value={text} maxLength={6000} onChange={(e) => setText(e.target.value)} />
        <div className="grid grid-cols-3 gap-2">{(["hint", "steps", "answer"] as const).map((l) => <Button key={l} size="sm" variant={l === "answer" ? "primary" : "outline"} disabled={busy} onClick={() => ask(l)}><T k={`helper.${l}`} /></Button>)}</div></div>
    </section>}
  </>;
}
