import type { ReactNode } from "react";
import { ConsoleShell } from "@/components/console-shell";
import { isOperator, pageActor } from "@/lib/auth";
export const metadata = { title: "Operator" };
export default async function Layout({ children }: { children: ReactNode }) {
  const u = await pageActor("staff");
  const all: [string, string][] = [["/operator", "Overview"], ["/operator/tasks", "Task pocket"], ["/operator/help", "Help queue"], ["/operator/event", "Announce & timeline"], ["/operator/points", "People & points"], ["/operator/finale", "Finale"], ["/operator/history", "Undo changes"], ["/screen", "Big screen"], ...(u.role === "master" ? [["/master", "Site editor"] as [string, string]] : [])];
  return <ConsoleShell title="Operator console" undo={isOperator(u)} nav={isOperator(u) ? all : [["/operator/help", "Help queue"], ...(u.role === "mentor" ? [["/mentor", "My students"] as [string, string]] : [])]}>{children}</ConsoleShell>;
}
