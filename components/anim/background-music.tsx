"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { loadExperience } from "./experience";

/** Only authenticated application screens, not public login, cards or projector. */
export function BackgroundMusic({ authenticated }: { authenticated: boolean }) {
  const path = usePathname();
  const enabled = authenticated && !/^\/(login|forgot|reset|screen|verify|card|anim-preview)(\/|$)/.test(path);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false, cleanup: (() => void) | undefined;
    loadExperience().then((engine) => {
      if (!cancelled && host.current) cleanup = engine.mountBackground(host.current);
    }).catch(() => { /* Music must not affect application operation. */ });
    return () => { cancelled = true; cleanup?.(); };
  }, [enabled]);
  return <div ref={host} />;
}
