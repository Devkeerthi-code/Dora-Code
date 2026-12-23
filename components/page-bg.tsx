"use client";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";
import { bgPageFor } from "@/lib/settings";
import { imageUrl } from "@/lib/utils";
import { useSite } from "./site";

/** The organisers' background picture for this page, fixed behind everything so it fills the whole page while scrolling. */
export function PageBackground() {
  const { backgrounds } = useSite().settings.theme, page = bgPageFor(usePathname() ?? "/"), ref = page ? backgrounds[page] : undefined;
  if (!ref) return null;
  return <div aria-hidden="true" data-testid="page-bg" className="page-bg" style={{ "--page-bg": `url("${imageUrl(ref)}")` } as CSSProperties} />;
}
