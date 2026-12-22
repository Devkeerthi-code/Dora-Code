import type { ReactNode } from "react";
import { ConsoleShell } from "@/components/console-shell";
import { pageActor } from "@/lib/auth";
export const metadata = { title: "Mentor" };
export default async function Layout({ children }: { children: ReactNode }) {
  const u = await pageActor("mentor");
  return <ConsoleShell title={`Mentor: ${u.name || u.email}`} nav={[["/mentor", "My students"], ["/operator/help", "Help queue"]]}>{children}</ConsoleShell>;
}
