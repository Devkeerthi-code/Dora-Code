import type { ReactNode } from "react";
import { ConsoleShell } from "@/components/console-shell";
import { pageActor } from "@/lib/auth";
export const metadata = { title: "Site editor" };
const NAV: [string, string][] = [["/master", "Start"], ["/master/theme", "Look"], ["/master/sections", "Page sections"], ["/master/assets", "Images"], ["/master/settings", "Switches"], ["/master/users", "People"], ["/master/badges", "Badges"], ["/master/feedback", "Feedback form"], ["/master/certificate", "Certificate"], ["/master/history", "Versions"], ["/master/audit", "Audit log"], ["/operator", "Operator console"]];
export default async function Layout({ children }: { children: ReactNode }) {
  await pageActor("master");
  return <ConsoleShell title="Site editor" nav={NAV} undo>{children}</ConsoleShell>;
}
