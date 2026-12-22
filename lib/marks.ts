import type { Weights } from "./types";

/** The Doracakes a mentor can give for a mission: its mission and creativity shares, as in lib/scoring. */
export const marksOutOf = (max: number, w: Weights) => ({ mission: Math.round((max * w.mission) / 100), creativity: Math.round((max * w.creativity) / 100) });

/** A mentor's marks, turned into the 0–1 scores the points maths uses. */
export function toScores(m: { mission: number; creativity: number }, out: { mission: number; creativity: number }) {
  // shortcut: a mission with no mission share counts as fully attempted, so speed and the effort top-up still apply.
  return { attempt: out.mission ? Math.min(1, m.mission / out.mission) : 1, creativity: out.creativity ? Math.min(1, m.creativity / out.creativity) : 0 };
}
/** Back from stored scores to the marks the mentor typed. */
export const toMarks = (g: { attempt: number; creativity: number }, out: { mission: number; creativity: number }) =>
  ({ mission: Math.round(g.attempt * out.mission), creativity: Math.round(g.creativity * out.creativity) });
