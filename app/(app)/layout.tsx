import type { ReactNode } from "react";
import { LiveProvider } from "@/components/live";
import { StudentShell } from "@/components/shell";
import { pageActor } from "@/lib/auth";
import { getEventState, getMe } from "@/lib/state";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const actor = await pageActor("student");
  const [event, me] = await Promise.all([getEventState(), getMe(actor)]);
  return <LiveProvider initialEvent={event} initialMe={me}><StudentShell>{children}</StudentShell></LiveProvider>;
}
