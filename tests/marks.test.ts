import { describe, expect, it } from "vitest";
import { marksOutOf, toMarks, toScores } from "@/lib/marks";
import { score } from "@/lib/scoring";

const weights = { participation: 20, mission: 50, creativity: 15, speed: 15 };
describe("mentor marks", () => {
  it("offers the mission and creativity shares of the maximum", () => {
    expect(marksOutOf(100, weights)).toEqual({ mission: 50, creativity: 15 });
    expect(marksOutOf(150, weights)).toEqual({ mission: 75, creativity: 23 });
  });
  it("turns marks into exactly those Doracakes, and back", () => {
    for (const max of [100, 150, 200, 250]) {
      const out = marksOutOf(max, weights);
      for (const m of [0, 1, Math.floor(out.mission / 3), out.mission]) for (const c of [0, 2, out.creativity]) {
        const s = toScores({ mission: m, creativity: c }, out);
        const p = score({ max, weights, floorPercent: 0, ...s, speedRank: null, validCount: 0 });
        expect([p.mission, p.creativity]).toEqual([m, c]);
        expect(toMarks(s, out)).toEqual({ mission: m, creativity: c });
      }
    }
  });
  it("gives the effort top-up to a genuine try, not to zero marks", () => {
    const out = marksOutOf(100, weights);
    const total = (m: number) => Object.values(score({ max: 100, weights, floorPercent: 60, ...toScores({ mission: m, creativity: 0 }, out), speedRank: null, validCount: 0 })).reduce((a, b) => a + b, 0);
    expect(total(20)).toBe(60); // 20 + 20 participation, topped up to 60
    expect(total(0)).toBe(20); // participation only
  });
  it("counts a mission with no mission share as attempted", () => {
    expect(toScores({ mission: 0, creativity: 5 }, { mission: 0, creativity: 10 })).toEqual({ attempt: 1, creativity: 0.5 });
  });
});
