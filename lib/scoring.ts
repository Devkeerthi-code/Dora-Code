import type { Weights } from "./types";

/** All Doracake maths lives here. */
export const GENUINE = 0.3; // below this the work is empty or off-topic
export const DONE = 0.5; // enough done to join the speed ranking
export type Components = { participation: number; mission: number; creativity: number; speed: number; floor: number; override: number };
const unit = (n: number) => Math.min(1, Math.max(0, Number(n) || 0));

/** rank is 0 for the fastest. Full marks for first, then a straight line down to 0 at the halfway point. */
export function speedFactor(rank: number | null, valid: number) {
  return rank === null || valid < 1 ? 0 : Math.max(0, 1 - rank / (valid * 0.5));
}
export function score(i: { max: number; weights: Weights; floorPercent: number; attempt: number; creativity: number; speedRank: number | null; validCount: number; override?: number | null }): Components {
  const share = (w: number, part = 1) => Math.round((i.max * w * part) / 100);
  const attempt = unit(i.attempt);
  const participation = share(i.weights.participation), mission = share(i.weights.mission, attempt), creativity = share(i.weights.creativity, unit(i.creativity));
  const speed = Math.min(attempt >= DONE ? share(i.weights.speed, speedFactor(i.speedRank, i.validCount)) : 0, Math.max(0, i.max - participation - mission - creativity));
  const earned = participation + mission + creativity + speed;
  const floor = attempt >= GENUINE ? Math.max(0, Math.ceil((i.max * i.floorPercent) / 100) - earned) : 0;
  return { participation, mission, creativity, speed, floor, override: i.override == null ? 0 : i.override - earned - floor };
}
export const sum = (c: Components) => Object.values(c).reduce((a, b) => a + b, 0);

/** Bonus for the operator's top picks, on top of the task's maximum. */
export const BEST = { 1: { variant: "gold", share: 0.15 }, 2: { variant: "silver", share: 0.1 }, 3: { variant: "bronze", share: 0.05 } } as const;
export const bestBonus = (rank: 1 | 2 | 3, max: number) => Math.round(max * BEST[rank].share);
