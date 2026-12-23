import type { Metadata, Viewport } from "next";
import type { CSSProperties, ReactNode } from "react";
import { BackgroundMusic } from "@/components/anim/background-music";
import { PageBackground } from "@/components/page-bg";
import { SiteProvider } from "@/components/site";
import { getActor } from "@/lib/auth";
import { getSite } from "@/lib/site";
import { imageUrl } from "@/lib/utils";
import "./globals.css";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export async function generateMetadata(): Promise<Metadata> {
  const { content, settings } = await getSite();
  return { title: { default: `${content["site.name"]} | ${settings.event.name}`, template: `%s | ${content["site.name"]}` }, description: "The home of the Dora-Code workshop by Accelerate RVCE.", icons: "/icon.svg" };
}
export default async function RootLayout({ children }: { children: ReactNode }) {
  const [{ content, settings }, actor] = await Promise.all([getSite(), getActor()]);
  const t = settings.theme;
  const fonts = [...new Set([t.heading_font, t.body_font])].map((f) => `family=${f.replaceAll(" ", "+")}:wght@400;700`).join("&");
  const style = { "--primary": t.primary, "--accent": t.accent, "--bell": t.bell, "--door": t.door, "--background": t.background, "--card": t.card, "--ink": t.text,
    "--radius": `${t.radius}px`, "--heading-font": `"${t.heading_font}"`, "--body-font": `"${t.body_font}"`,
    // The first welcome picture doubles as the faint sketch sheet behind every page (refs are checked to be file:<uuid>).
    ...(t.hero_images[0] && { "--sketch": `url("${imageUrl(t.hero_images[0])}")` }) } as CSSProperties;
  return <html lang="en" style={style} data-pattern={t.pattern}>
    <head><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href={`https://fonts.googleapis.com/css2?${fonts}&display=swap`} /></head>
    <body><SiteProvider content={content} settings={settings} isMaster={actor?.role === "master"}><PageBackground />{children}</SiteProvider><BackgroundMusic authenticated={!!actor} />
      {/* Credit line at the very bottom of every page, deliberately tiny and faint. */}
      <p className="py-1 text-center text-[8px] leading-none opacity-40">Developed by Dev Keerthi P</p></body>
  </html>;
}
