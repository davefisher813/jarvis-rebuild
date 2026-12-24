import { describe, expect, it } from "vitest";
import { QUIET, quietStart, quietStep } from "./quiet";

/** Plays levels, one every 60 ms, and answers when it stopped (ms), or null. */
const play = (levels: number[]) => {
  const s = quietStart(0);
  for (let i = 0; i < levels.length; i++) if (quietStep(s, levels[i]!, (i + 1) * 60)) return (i + 1) * 60;
  return null;
};
const run = (level: number, ms: number) => Array.from({ length: Math.round(ms / 60) }, (_, i) => level * (0.9 + 0.2 * ((i * 7) % 5) / 5));

describe("it stops when he does", () => {
  it("in a quiet room, a second after the words", () => {
    const at = play([...run(0.004, 600), ...run(0.12, 1500), ...run(0.004, 4000)])!;
    expect(at).toBeGreaterThan(2100 + QUIET.after - 120);
    expect(at).toBeLessThan(2100 + QUIET.after + 300);
  });
  it("over a gym's own noise, which is never quiet", () => {
    const at = play([...run(0.03, 900), ...run(0.2, 1500), ...run(0.03, 5000)])!;
    expect(at).toBeLessThan(2400 + QUIET.after + 900);
  });
  it("over loud music, once his voice has stood above it", () => {
    expect(play([...run(0.07, 900), ...run(0.3, 1500), ...run(0.07, 6000)])!).toBeLessThan(2400 + QUIET.after + 300);
  });
  it("a breath between the weight and the reps does not cut him off", () => {
    const at = play([...run(0.004, 300), ...run(0.12, 700), ...run(0.004, 700), ...run(0.12, 500), ...run(0.004, 4000)])!;
    expect(at).toBeGreaterThan(2200);
  });
  it("nothing said ends on its own, and a room that never lets go ends at the cap", () => {
    expect(play(run(0.004, 20000))).toBeLessThanOrEqual(QUIET.nothing + 60);
    expect(play(run(0.5, 30000))!).toBeLessThanOrEqual(QUIET.nothing + QUIET.most);
  });
});
