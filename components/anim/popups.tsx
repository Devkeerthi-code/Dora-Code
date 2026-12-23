"use client";
import { useEffect, useRef, useState } from "react";
import { loadExperience } from "./experience";
// The animation artwork and dialogue are defined in the shared static runtime.
const CUES = {
  welcome: { priority: 3 }, mission: { priority: 4 }, start: { priority: 2 },
  submitted: { priority: 4 }, approved: { priority: 5 }, reward: { priority: 1 },
  surprise: { priority: 6 }, rank: { priority: 2 }, encourage: { priority: 1 },
  guide: { priority: 1 }, session: { priority: 3 }, badge: { priority: 4 },
  announcement: { priority: 3 }, theme: { priority: 3 }, help: { priority: 2 },
  helped: { priority: 3 }, checkin: { priority: 3 }, closed: { priority: 3 },
  finale: { priority: 7 },
} as const;
export type CueName = keyof typeof CUES;
export const cueNames = Object.keys(CUES) as CueName[];

const EVENT = "mp-cue", PENDING = "mp_cue_pending", SHOW_MS = 4200;
export const cue = (name: CueName) => dispatchEvent(new CustomEvent(EVENT, { detail: name }));
/** For a cue that has to survive a full page load, such as the welcome after login. */
export const cueNextPage = (name: CueName) => { try { sessionStorage.setItem(PENDING, name); } catch { /* private mode */ } };

/** Shows one character at a time; the rest wait, most important first. */
export function Popups() {
  const [queue, setQueue] = useState<{ name: CueName; id: number }[]>([]);
  useEffect(() => {
    let id = 0;
    const add = (name: CueName) => {
      if (!(name in CUES)) return;
      setQueue((q) => {
        if (q.some((x) => x.name === name)) return q;
        const [now, ...rest] = q, next = { name, id: ++id };
        const waiting = [...rest, next].sort((a, b) => CUES[b.name].priority - CUES[a.name].priority).slice(0, 4);
        return now ? [now, ...waiting] : [next];
      });
    };
    const on = (e: Event) => add((e as CustomEvent<CueName>).detail);
    addEventListener(EVENT, on);
    try { const p = sessionStorage.getItem(PENDING); if (p) { sessionStorage.removeItem(PENDING); add(p as CueName); if (p === "welcome") add("guide"); } } catch { /* private mode */ }
    return () => removeEventListener(EVENT, on);
  }, []);
  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setQueue((q) => q.slice(1)), SHOW_MS);
    return () => clearTimeout(t);
  }, [current]);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!current) return;
    let cancelled = false, remove: (() => void) | undefined;
    loadExperience().then((engine) => {
      if (!cancelled && host.current) remove = engine.mountCue(host.current, current.name);
    }).catch(() => { /* The existing app stays usable without decorative animations. */ });
    return () => { cancelled = true; remove?.(); };
  }, [current]);
  return <div ref={host} />;
}
