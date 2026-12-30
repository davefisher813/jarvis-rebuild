// THE END-OF-SPEECH RULE AND WHERE A LONG RECORDING IS SPLIT (speech/pause.ts). His tap ends a dictation. A pause to think never does.
import { describe, it, expect } from "vitest";
import { FRAME_MS, PAUSE, afterSplit, hear, pauseStart, type PauseState } from "./pause";

const VOICE = 0.12, ROOM = 0.004;
/** Plays a room to it: [ms, level] stretches. Returns the first split (in ms from the part's start) and whether it ended. A voice is said in
 *  syllables, as a voice is: about a fifth of a second each, with the small gap of a consonant between them. */
const syllables = (t: number) => (t % 240 < 200 ? VOICE * (0.7 + 0.3 * ((t / FRAME_MS) % 5) / 5) : ROOM * 2);
function play(s: PauseState, stretches: [number, number][], through = false): { splitMs: number | null; ended: boolean; atMs: number } {
  let ms = 0;
  for (const [len, level] of stretches) for (let t = 0; t < len; t += FRAME_MS) {
    const h = hear(s, level === VOICE ? syllables(t) : level);
    ms += FRAME_MS;
    if (h.splitAt !== null && through) { afterSplit(s, h.splitAt); if (h.ended) return { splitMs: null, ended: true, atMs: ms }; continue; }
    if (h.splitAt !== null) return { splitMs: h.splitAt * FRAME_MS, ended: h.ended, atMs: ms };
    if (h.ended) return { splitMs: null, ended: true, atMs: ms };
  }
  return { splitMs: null, ended: false, atMs: ms };
}

describe("a pause to think is not the end", () => {
  it("the settled number is thirty seconds, never the phone dictation's second or two", () => {
    expect(PAUSE.end).toBe(30_000);
  });

  for (const gap of [1_100, 3_000, 8_000, 15_000, 25_000]) {
    it(`he stops for ${gap / 1000} s in the middle of a thought and it goes on listening`, () => {
      const r = play(pauseStart(), [[4_000, VOICE], [gap, ROOM], [2_000, VOICE]], true);
      expect(r.ended).toBe(false);
    });
  }

  it("thirty seconds of nothing after he spoke finishes it for him, and not a moment before", () => {
    // A part is split off on the way (past twenty seconds, in the quiet). That does not start the thirty seconds again.
    const r = play(pauseStart(), [[4_000, VOICE], [40_000, ROOM]], true);
    expect(r.ended).toBe(true);
    expect(r.atMs).toBeGreaterThanOrEqual(4_000 + PAUSE.end);
    expect(r.atMs).toBeLessThan(4_000 + PAUSE.end + 400);
    expect(play(pauseStart(), [[4_000, VOICE], [29_000, ROOM]], true).ended).toBe(false);
  });

  it("a microphone opened and never spoken into is finished after the same quiet", () => {
    expect(play(pauseStart(), [[31_000, ROOM]]).ended).toBe(true);
  });

  it("talking over a loud room is still talking: a voice above the music never reads as quiet", () => {
    const s = pauseStart();
    let ended = false;
    for (let ms = 0; ms < 90_000; ms += FRAME_MS) {
      // Music at a steady level, and a voice over it in syllables: on for 240 ms, off for 160.
      const talking = (ms % 400) < 240;
      if (hear(s, talking ? 0.16 : 0.05).ended) ended = true;
    }
    expect(ended).toBe(false);
  });
});

describe("a long recording goes up in parts, split only where he paused", () => {
  it("nothing is split in the first twenty seconds, however he pauses: a short dictation is one recording", () => {
    const r = play(pauseStart(), [[3_000, VOICE], [2_000, ROOM], [5_000, VOICE], [1_500, ROOM], [6_000, VOICE]]);
    expect(r.splitMs).toBeNull();
  });

  it("past twenty seconds the first real pause is the split, in the middle of the quiet, so neither word is touched", () => {
    const r = play(pauseStart(), [[22_000, VOICE], [2_000, ROOM], [5_000, VOICE]]);
    // The pause runs 22.0 s to 24.0 s. It is taken 600 ms in, at the middle of the quiet so far.
    expect(r.atMs).toBeGreaterThanOrEqual(22_000 + PAUSE.split);
    expect(r.atMs).toBeLessThan(22_000 + PAUSE.split + 100);
    expect(r.splitMs!).toBeGreaterThan(22_000 + 200);
    expect(r.splitMs!).toBeLessThan(r.atMs - 200);
  });

  it("a breath between words is not a split", () => {
    const r = play(pauseStart(), [[22_000, VOICE], [300, ROOM], [3_000, VOICE], [400, ROOM], [3_000, VOICE]]);
    expect(r.splitMs).toBeNull();
  });

  it("a minute with no pause at all is split at its quietest moment, never past the size the server takes", () => {
    const s = pauseStart();
    let split: number | null = null, ms = 0;
    for (; ms < 61_000 && split === null; ms += FRAME_MS) {
      // A dip, not a pause, between 55.0 and 55.3 s.
      const level = ms >= 55_000 && ms < 55_300 ? 0.02 : syllables(ms);
      split = hear(s, level).splitAt;
    }
    expect(split).not.toBeNull();
    expect(ms).toBeLessThanOrEqual(PAUSE.partMost + FRAME_MS);
    expect(split! * FRAME_MS).toBeGreaterThanOrEqual(55_000);
    expect(split! * FRAME_MS).toBeLessThanOrEqual(55_300);
  });

  it("after a split the next part is measured from its own start", () => {
    const s = pauseStart();
    const first = play(s, [[22_000, VOICE], [2_000, ROOM]]);
    afterSplit(s, first.splitMs! / FRAME_MS);
    expect(s.levels.length * FRAME_MS).toBe(first.atMs - first.splitMs!);
    // The rest of that same pause is not a second split: the new part has not run twenty seconds.
    expect(play(s, [[1_000, ROOM], [5_000, VOICE], [1_000, ROOM]]).splitMs).toBeNull();
  });
});
