"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { EventState, Me } from "@/lib/state";
import { useSite } from "./site";

type Live = { event: EventState; me: Me; now: () => number; online: boolean; refreshMe: () => Promise<void> };
const LiveContext = createContext<Live | null>(null);
export const useLive = () => useContext(LiveContext)!;

/** Runs fn once the page has fully loaded, so a refresh never lands while the page is still starting up. */
const afterLoad = (fn: () => void) => (document.readyState === "complete" ? fn() : addEventListener("load", fn, { once: true }));

/** Opens one event stream. It closes while the tab is hidden and catches up when the student comes back. */
export function useSignals(on: (type: string, v: string) => void, onOnline?: (ok: boolean) => void) {
  const cb = useRef({ on, onOnline });
  cb.current = { on, onOnline };
  useEffect(() => {
    let es: EventSource | null = null, retry: ReturnType<typeof setTimeout>, hide: ReturnType<typeof setTimeout>, first = true;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const connect = () => {
      clearTimeout(retry); es?.close();
      es = new EventSource("/api/stream");
      es.onmessage = (m) => {
        const s = JSON.parse(m.data) as { type: string; v?: string; all?: boolean };
        cb.current.onOnline?.(true);
        // The page may have been drawn from a copy made just before a change it then missed, so ask again for that version.
        if (s.type === "hello") { cb.current.on(first ? "hello" : "resync", s.v ?? ""); first = false; return; }
        // Signals to everybody are spread over half a second so a full hall doesn't ask at the same instant.
        const t = setTimeout(() => { timers.delete(t); cb.current.on(s.type, s.v ?? ""); }, s.all ? Math.random() * 500 : 0);
        timers.add(t);
      };
      es.onerror = () => { if (es?.readyState === EventSource.CLOSED) retry = setTimeout(connect, 3000 + Math.random() * 3000); };
    };
    const visibility = () => {
      clearTimeout(hide);
      if (document.hidden) hide = setTimeout(() => { es?.close(); es = null; }, 60_000);
      else if (!es) connect();
    };
    const up = () => { cb.current.onOnline?.(true); connect(); }, down = () => cb.current.onOnline?.(false);
    connect();
    document.addEventListener("visibilitychange", visibility); addEventListener("online", up); addEventListener("offline", down);
    return () => { es?.close(); clearTimeout(retry); clearTimeout(hide); timers.forEach(clearTimeout); document.removeEventListener("visibilitychange", visibility); removeEventListener("online", up); removeEventListener("offline", down); };
  }, []);
}

export function LiveProvider({ initialEvent, initialMe, children }: { initialEvent: EventState; initialMe: Me; children: ReactNode }) {
  const router = useRouter();
  const [event, setEvent] = useState(initialEvent);
  const [me, setMe] = useState(initialMe);
  const [online, setOnline] = useState(true);
  const offset = useRef(0);
  // The server's clock decides, so changing the time on a phone does nothing.
  const now = useCallback(() => Date.now() + offset.current, []);
  const load = useCallback(async <X,>(url: string): Promise<X | null> => {
    for (let i = 0; i < 4; i++) {
      const r = await fetch(url, { cache: "no-store" }).catch(() => null);
      if (r?.status === 401 || r?.status === 403) { location.href = "/login"; return null; }
      if (r?.ok) { setOnline(true); return r.json(); }
      if (!r) setOnline(false);
      await new Promise((ok) => setTimeout(ok, 1500 * 2 ** i));
    }
    return null;
  }, []);
  const refreshEvent = useCallback(async (v = "") => {
    const sent = Date.now(), e = await load<EventState>(`/api/state/event?v=${v}`);
    if (e) { offset.current = e.now - (sent + Date.now()) / 2; setEvent((old) => (e.now > old.now ? e : old)); }
  }, [load]);
  const refreshMe = useCallback(async () => { const m = await load<Me>("/api/state/me"); if (m) setMe(m); }, [load]);

  useEffect(() => { refreshEvent(); }, [refreshEvent]);
  useSignals((type, v) => {
    if (type === "event" || type === "resync" || type === "hello") refreshEvent(v);
    if (type === "me" || type === "resync") refreshMe();
    if (type === "site") { setTimeout(() => afterLoad(() => router.refresh()), 1100); refreshEvent(v); }
    dispatchEvent(new CustomEvent("mp-signal", { detail: { type, v } }));
  }, setOnline);
  // When a timer runs out, ask the server once: it closes the task and tells everyone.
  useEffect(() => {
    const ends = event.tasks.filter((t) => t.status === "live" && !t.paused_at).map((t) => new Date(t.released_at!).getTime() + (t.duration_seconds + t.paused_seconds) * 1000 - now()).filter((ms) => ms > -8000 && ms < 2 ** 31 - 10_000);
    if (!ends.length) return;
    const t = setTimeout(() => refreshEvent(), Math.min(...ends) + 7000 + Math.random() * 1500);
    return () => clearTimeout(t);
  }, [event, now, refreshEvent]);
  return <LiveContext.Provider value={{ event, me, now, online, refreshMe }}>{children}</LiveContext.Provider>;
}

/** Re-renders a server page when something it shows has changed. */
export function RefreshOn({ types }: { types: string[] }) {
  const router = useRouter();
  const last = useRef<ReturnType<typeof setTimeout>>(undefined);
  useSignals((type) => { if (type === "resync" || types.includes(type)) { clearTimeout(last.current); last.current = setTimeout(() => afterLoad(() => router.refresh()), 400); } });
  return null;
}
export function useTick(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]);
}

/** Sound is off until the student turns it on. */
export function useSound() {
  const { settings } = useSite();
  return useCallback((notes: number[] = [880, 1318]) => {
    if (!settings.toggles.sound_effects || localStorage.getItem("mp_sound") !== "on") return;
    const ac = new AudioContext();
    notes.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), at = ac.currentTime + i * 0.14;
      o.frequency.value = f; g.gain.setValueAtTime(0.12, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.5);
    });
    setTimeout(() => ac.close(), 1500);
  }, [settings.toggles.sound_effects]);
}
