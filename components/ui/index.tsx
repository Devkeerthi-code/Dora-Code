"use client";
// shadcn/ui building blocks, restyled to the theme and kept in one file.
import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { VariantProps } from "class-variance-authority";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from "react";
import { undoChange } from "@/actions/undo";
import type { Result } from "@/lib/action";
import { cn } from "@/lib/utils";
import { buttonVariants } from "./variants";
export { buttonVariants };

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;
export const Button = ({ className, variant, size, type = "button", ...p }: ButtonProps) => <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...p} />;

export const Card = ({ className, ...p }: ComponentProps<"div">) => <div className={cn("bg-card rounded-card border-2 border-line p-4 sm:p-5", className)} {...p} />;
const control = "w-full rounded-control border-2 border-line bg-card px-3 py-2 text-base text-ink min-h-11 focus:border-primary aria-invalid:border-accent";
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cn(control, className)} {...p} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea rows={4} className={cn(control, className)} {...p} />;
export const Select = ({ className, ...p }: ComponentProps<"select">) => <select className={cn(control, className)} {...p} />;

export function Field({ label, help, children }: { label: ReactNode; help?: ReactNode; children: (id: { id: string; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  return <div className="grid gap-1.5">
    <label htmlFor={id} className="font-bold">{label}</label>
    {children({ id, "aria-describedby": help ? id + "h" : undefined })}
    {help && <p id={id + "h"} className="text-sm text-muted">{help}</p>}
  </div>;
}
export const Check = ({ label, className, ...p }: { label: ReactNode } & ComponentProps<"input">) =>
  <label className={cn("flex items-start gap-3 py-1.5", className)}><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-(--primary)" {...p} /><span>{label}</span></label>;

export function Note({ tone = "info", children, className }: { tone?: "info" | "bad" | "good" | "warn"; children: ReactNode; className?: string }) {
  if (!children) return null;
  const look = { info: "border-primary bg-soft", bad: "border-accent bg-accent/10", good: "border-[#1c7c4a] bg-[#1c7c4a]/10", warn: "border-bell bg-bell/25" }[tone];
  return <div role={tone === "bad" ? "alert" : "status"} className={cn("rounded-control border-2 px-3 py-2", look, className)}>{children}</div>;
}
export const Pill = ({ className, ...p }: ComponentProps<"span">) => <span className={cn("inline-flex items-center gap-1 rounded-full bg-soft px-2.5 py-0.5 text-sm font-bold", className)} {...p} />;
export const Bar = ({ value, label }: { value: number; label: string }) =>
  <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, value * 100)}%` }} /></div>;

export function Dialog({ open, onOpenChange, title, children, wide }: { open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  return <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}><DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[#0F2A3F]/60" />
    <DialogPrimitive.Content aria-describedby={undefined} className={cn("from-pocket fixed inset-x-3 top-[6dvh] z-50 mx-auto max-h-[88dvh] overflow-auto rounded-card border-3 border-primary bg-card p-5", wide ? "max-w-3xl" : "max-w-md")}>
      <div className="mb-3 flex items-start justify-between gap-3"><DialogPrimitive.Title className="text-2xl">{title}</DialogPrimitive.Title>
        <DialogPrimitive.Close className="size-11 shrink-0 rounded-full bg-soft text-xl" aria-label="Close">×</DialogPrimitive.Close></div>
      {children}
    </DialogPrimitive.Content></DialogPrimitive.Portal></DialogPrimitive.Root>;
}

/** Runs a server action, keeping track of "working…" and the message to show. */
export function useAct() {
  // Not a transition: a navigation started inside a long one can wait forever.
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const run = async <T,>(work: () => Promise<Result<T>>, done?: string | ((data: T) => string | void)) => {
    setNote(null); setPending(true);
    const r = await work().catch((): Result<T> => ({ ok: false, error: "We couldn't reach the server. Check your internet and try again." }));
    setPending(false);
    if (!r.ok) return setNote({ tone: "bad", text: r.error });
    const text = typeof done === "function" ? done(r.data) : done;
    if (text) setNote({ tone: "good", text });
    // Every staff change can be taken back, even after its dialog has closed.
    if (r.undo) offerUndo(r.undo, "Done ✓"); // the details stay beside the button
  };
  return { pending, run, note, say: note && <Note tone={note.tone}>{note.text}</Note> };
}

let showUndo: ((u: { id: string; text: string }) => void) | null = null;
const offerUndo = (id: string, text: string) => showUndo?.({ id, text });
/** The bar with an Undo button for the last staff change. Rendered once by the console layout. */
export function UndoBar() {
  const [u, setU] = useState<{ id: string; text: string } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), router = useRouter();
  useEffect(() => { showUndo = (x) => { setU(x); setError(""); }; return () => { showUndo = null; }; }, []);
  useEffect(() => { if (!u || busy || error) return; const t = setTimeout(() => setU(null), 30_000); return () => clearTimeout(t); }, [u, busy, error]);
  if (!u) return null;
  const undo = async () => {
    setBusy(true);
    const r = await undoChange({ id: u.id }).catch(() => ({ ok: false as const, error: "We couldn't reach the server. Check your internet and try again." }));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
    if (r.undo) setU({ id: r.undo, text: "Undone ✓" }); else setU(null); // undoing the undo brings it back
  };
  return <div role="status" data-testid="undo-bar" className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-card border-2 border-line bg-card p-3 shadow-lg">
    <span className="flex-1">{error || u.text}</span>
    {!error && <Button size="sm" variant="outline" disabled={busy} onClick={undo}>{busy ? "Undoing…" : "Undo"}</Button>}
    <Button size="sm" variant="ghost" aria-label="Close" onClick={() => setU(null)}>✕</Button>
  </div>;
}
/** A button that runs one action and shows any problem next to it. */
export function ActButton<T>({ act, done, confirm, children, ...p }: { act: () => Promise<Result<T>>; done?: string | ((d: T) => string | void); confirm?: string } & Omit<ButtonProps, "onClick">) {
  const { pending, run, say } = useAct();
  const [asking, ask] = useState(false);
  return <>
    <Button {...p} disabled={pending || p.disabled} onClick={() => (confirm ? ask(true) : run(act, done))}>{pending ? "Working…" : children}</Button>
    {say}
    {confirm && <Dialog open={asking} onOpenChange={ask} title="Are you sure?"><p className="mb-4">{confirm}</p>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => ask(false)}>Cancel</Button><Button variant={p.variant === "outline" ? "primary" : p.variant} onClick={() => { ask(false); run(act, done); }}>Yes, {typeof children === "string" ? children.toLowerCase() : "do it"}</Button></div></Dialog>}
  </>;
}
