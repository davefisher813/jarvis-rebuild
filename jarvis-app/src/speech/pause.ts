// WHERE HE PAUSED (speech, 26 December 2026). Dictation is ended by his own tap: a pause to think is not the end of what he is saying, and every
// short timer the phone's own dictation uses cuts a person off in the middle of a thought. So this file never throws a sound away and never ends
// a recording on a short silence. It answers two smaller questions about the level of the room:
//   - where can a LONG recording be split, so each part goes up while he is still talking? Only in a real pause, never inside a word.
//   - has he walked away with the microphone on? Only after a long quiet (PAUSE.end) is the recording finished for him, and what he said is kept.
// "Quiet" is measured against the room as it was a moment ago (the same idea as speech/quiet.ts, which is the workout's and is not changed here).

/** One reading is this long. */
export const FRAME_MS = 20;

export const PAUSE = {
  /** A recording is split no earlier than this (ms): fewer, longer parts read better and cost fewer calls. */
  partMin: 20_000,
  /** A quiet this long (ms) is a place to split. */
  split: 600,
  /** No part is longer than this (ms): 60 s of samples is a 1.9 MB file, under the server's 3 MB. */
  partMost: 60_000,
  /** Looking back this far (ms) for the quietest place when a part has to be split without a pause. */
  lookBack: 8_000,
  /** THE END-OF-SPEECH RULE: only a quiet this long (ms) finishes a dictation by itself. Thirty seconds, because a pause to think while composing a
   *  message runs to several seconds and now and then past ten, and a recording ended early costs him his place; a microphone left on in a pocket
   *  costs a little battery. His tap is the end; this is for the recording he forgot. */
  end: 30_000,
} as const;

/** A reading this many times the room's own level is a voice. Low on purpose: in a loud room a voice is not far above it. */
const LOUD_OVER_ROOM = 1.8;

export interface PauseState {
  /** The room's own level, slowly followed. */
  floor: number;
  /** His voice at its loudest, slowly forgotten. */
  peak: number;
  /** Readings so far in this part. */
  levels: number[];
  /** The reading at which a voice was last above the room, or -1. */
  lastLoud: number;
  /** Readings in a row, up to now, with no voice above the room. Counted across parts. */
  quietRun: number;
  spoke: boolean;
}

export const pauseStart = (): PauseState => ({ floor: 0.012, peak: 0, levels: [], lastLoud: -1, quietRun: 0, spoke: false });

export interface Heard {
  /** Split the part here: this many readings from its start. Null: not now. */
  splitAt: number | null;
  /** He has been quiet long enough that the recording should finish itself. */
  ended: boolean;
}

/** One reading of the level (0 to 1). Pure, so a room can be played to it in a test. */
export function hear(s: PauseState, level: number): Heard {
  // The room is followed down at once and up only slowly (about half a minute), so a long sentence is never taken for the room. Every mistake
  // this can make is made toward "he is still talking": a recording that goes on costs nothing, and one that is ended early costs his place.
  s.floor = level < s.floor ? s.floor * 0.7 + level * 0.3 : Math.min(0.2, s.floor * 0.9993 + level * 0.0007);
  s.peak = Math.max(level, s.peak * 0.999);
  const loud = level > Math.max(0.015, s.floor * LOUD_OVER_ROOM, s.peak * 0.08);
  s.levels.push(level);
  const n = s.levels.length;
  if (loud) { s.lastLoud = n - 1; s.quietRun = 0; s.spoke = true; } else s.quietRun++;
  const ended = s.quietRun * FRAME_MS >= PAUSE.end;
  const ms = n * FRAME_MS;
  let splitAt: number | null = null;
  if (ms >= PAUSE.partMin && s.lastLoud >= 0 && s.quietRun * FRAME_MS >= PAUSE.split) {
    // The middle of the quiet so far: the end of his last word stays with it, and the start of the next is not touched.
    splitAt = n - Math.floor(Math.min(s.quietRun, n) / 2);
  } else if (ms >= PAUSE.partMost) {
    // No pause in a minute. The quietest fifth of a second in the last few is the least bad place.
    const from = Math.max(1, n - PAUSE.lookBack / FRAME_MS), win = 10;
    let best = Infinity, at = n;
    for (let i = from; i + win <= n; i++) {
      let sum = 0;
      for (let k = 0; k < win; k++) sum += s.levels[i + k]!;
      if (sum < best) { best = sum; at = i + win / 2; }
    }
    splitAt = at;
  }
  return { splitAt, ended };
}

/** After a split at `at`, the readings after it begin the next part. */
export function afterSplit(s: PauseState, at: number): void {
  s.levels = s.levels.slice(at);
  s.lastLoud = s.lastLoud >= at ? s.lastLoud - at : -1;
  // quietRun is how long he has been quiet, whatever part that began in: a split does not start the thirty seconds again.
}
