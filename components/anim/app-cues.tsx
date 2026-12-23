"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useBoard } from "../board";
import { useFinale } from "../finale-popup";
import { useLive, useTick } from "../live";
import { timelineStatus } from "@/lib/time";
import { changedCues, cueSnapshot } from "./cue-events";
import { useSite } from "../site";
import { cue, cueNames, Popups, type CueName } from "./popups";
import styles from "./anim.module.css";

/** Turns changes the app already receives into character cues. It only reads state; it changes nothing. */
export function AppCues() {
  const { me, event, now } = useLive(), path = usePathname(), finale = useFinale();
  useTick(5000); // Sessions start according to the existing server clock, even without a signal.
  const sessionKey = JSON.stringify(event.timeline.filter(i => timelineStatus(i, now()) === "live").map(i => i.id));
  const before = useRef(cueSnapshot(event, me, JSON.parse(sessionKey)));
  const shown = useRef(new Set<string>());
  // Remember the release even if the user was in the operator console when it happened.
  // Without this, returning to Home after releasing a task treated it as old state.
  useEffect(() => {
    let newMission = false;
    for (const task of event.tasks.filter(t => t.status === "live")) {
      const key = `mp_live_cue:${me.id}:${task.id}:${task.released_at}`;
      if (shown.current.has(key)) continue;
      shown.current.add(key);
      try {
        if (sessionStorage.getItem(key)) continue;
        sessionStorage.setItem(key, "1");
      } catch { /* fall back to this mount's memory */ }
      newMission = true;
    }
    if (newMission) cue("mission");
  }, [event.tasks, me.id]);

  // Also show a useful guide once per signed-in tab, not merely after a fresh login.
  useEffect(() => {
    const key = `mp_dashboard_guide:${me.id}`;
    if (shown.current.has(key)) return;
    shown.current.add(key);
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch { /* in-memory deduplication still applies */ }
    cue("guide");
  }, [me.id]);

  useEffect(() => {
    const next = cueSnapshot(event, me, JSON.parse(sessionKey));
    for (const name of changedCues(before.current, next)) if (name !== "mission") cue(name);
    before.current = next;
  }, [me, event, sessionKey]);

  // Mission start: first time the student opens the released task, not each refresh.
  useEffect(() => {
    const id = path.startsWith("/task/") ? path.slice(6) : "";
    const task = event.tasks.find(t => t.id === id && t.status === "live");
    if (!task || me.submissions.some(x => x.task_id === id)) return;
    try {
      const key = `mp_started:${me.id}:${id}:${task.released_at}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch { return; }
    cue("start");
  }, [path, event.tasks, me.id, me.submissions]);

  // Event completion: the certificate is this student's to open.
  useEffect(() => {
    if (!finale.certificate) return;
    try { if (localStorage.getItem(`mp_finale_cue:${me.id}`)) return; localStorage.setItem(`mp_finale_cue:${me.id}`, "1"); } catch { return; }
    cue("finale");
  }, [finale.certificate, me.id]);

  return <><Popups />{useSite().settings.toggles.leaderboard_visible && <RankCue />}{process.env.NODE_ENV === "development" && <ReactionTestPanel />}</>;
}

/** Only a better place than the last one seen counts, so a refresh never repeats it. */
function RankCue() {
  const rank = useBoard(false)?.me?.rank, { me } = useLive();
  useEffect(() => {
    if (!rank) return;
    const key = `mp_rank:${me.id}`;
    try { const last = Number(localStorage.getItem(key)); if (last && rank < last) cue("rank"); localStorage.setItem(key, String(rank)); } catch { /* private mode */ }
  }, [rank, me.id]);
  return null;
}

/** Explicit localhost testing mode only. Never modifies real mission data. */
function ReactionTestPanel() {
  const path = usePathname();
  const [enabled, setEnabled] = useState(false);
  const [name, setName] = useState<CueName>("welcome");
  useEffect(() => {
    setEnabled(new URLSearchParams(window.location.search).get("animtest") === "1");
  }, [path]);
  if (!enabled) return null;
  return <aside className={styles.testPanel} aria-label="Local reaction tester">
    <strong>Test reactions</strong>
    <small>Visual preview only</small>
    <select aria-label="Choose a character reaction" value={name} onChange={e => setName(e.target.value as CueName)}>
      {cueNames.map(key => <option key={key} value={key}>{key[0].toUpperCase() + key.slice(1)}</option>)}
    </select>
    <button type="button" onClick={() => cue(name)}>Play reaction</button>
  </aside>;
}
