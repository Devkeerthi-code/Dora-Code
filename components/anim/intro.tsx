"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadExperience } from "./experience";
import s from "./anim.module.css";

export const INTRO_KEY = "mp_intro_seen";
const seen = () => { try { return sessionStorage.getItem(INTRO_KEY) === "1"; } catch { return true; } };

/** Plays once per browser session over the original login page. */
export function Intro() {
  const [open, setOpen] = useState(false), [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); if (!seen()) setOpen(true); }, []);
  const close = useCallback(() => { try { sessionStorage.setItem(INTRO_KEY, "1"); } catch { /* private mode */ } setOpen(false); }, []);
  return <>{open && <Stage onDone={close} />}{ready && !open && <button type="button" className={s.replay} onClick={() => setOpen(true)}>▶ Replay intro</button>}</>;
}

export function Stage({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  useEffect(() => { doneRef.current = onDone; }, [onDone]);
  useEffect(() => {
    let cancelled = false, unmount: (() => void) | undefined;
    loadExperience().then((engine) => {
      if (!cancelled && ref.current) unmount = engine.mountOpening(ref.current, () => doneRef.current());
    }).catch(() => { if (!cancelled) doneRef.current(); });
    return () => { cancelled = true; unmount?.(); };
  }, []);
  return <div ref={ref} />;
}
