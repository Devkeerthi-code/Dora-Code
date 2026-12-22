"use client";
import { useRouter } from "next/navigation";
import { undoChange } from "@/actions/undo";
import { ActButton, Pill } from "@/components/ui";
import { when } from "@/lib/utils";

export type Change = { id: number; action_id: string; at: string; who: string; what: string; target: string; undone: boolean; locked: boolean };
export function UndoList({ changes }: { changes: Change[] }) {
  const router = useRouter();
  if (!changes.length) return <p>No changes yet.</p>;
  return <ul className="grid gap-2">{changes.map((c) => <li key={c.id} data-testid="change" className="flex flex-wrap items-center gap-3 rounded-card border-2 border-line bg-card p-3">
    <span className="min-w-0 flex-1"><strong>{c.what}</strong>{c.target && <span> · {c.target}</span>}
      <span className="block text-sm text-muted" suppressHydrationWarning>{when(c.at)} by {c.who}</span></span>
    {c.undone ? <Pill>Undone</Pill> : c.locked ? <span className="text-sm text-muted">Only the master operator can undo this</span>
      : <ActButton size="sm" variant="outline" confirm={`Put back everything “${c.what}” changed?`} act={() => undoChange({ id: c.action_id })} done={() => { router.refresh(); return "Undone ✓"; }}>Undo</ActButton>}
  </li>)}</ul>;
}
