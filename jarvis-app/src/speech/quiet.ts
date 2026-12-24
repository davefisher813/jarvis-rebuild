// STOPS BY ITSELF WHEN HE DOES (the new workout pages, 24 December 2026). His hands are chalky and the phone is on the floor, so one tap
// starts a set and nothing has to be tapped to end it. The level is read off the same microphone the recorder writes from. A gym is
// loud, so "quiet" is measured against the room as it was a moment ago, never against silence; if the room never lets go, the cap does.

/** The three numbers, in one place so the tests and the page agree. */
export const QUIET = { after: 1100, nothing: 6000, most: 9000 } as const;

export interface QuietState { startedAt: number; floor: number; peak: number; spokeAt: number | null; lastLoud: number }
export const quietStart = (now: number): QuietState => ({ startedAt: now, floor: 0.012, peak: 0, spokeAt: null, lastLoud: now });

/** One reading of the level (0 to 1). True when it is time to stop. Pure, so the gym can be played to it in a test. */
export function quietStep(s: QuietState, level: number, now: number): boolean {
  // The floor falls fast and climbs slowly, so a voice stands above the room and a rack dropped does not become the room.
  s.floor = level < s.floor ? s.floor * 0.7 + level * 0.3 : Math.min(0.2, s.floor * 0.997 + level * 0.003);
  // And his voice is the loudest thing near the phone: once it has been heard, a level well under it is the room again.
  s.peak = Math.max(level, s.peak * 0.998);
  const loud = level > Math.max(0.02, s.floor * 2.4, s.peak * 0.35);
  if (loud) { s.spokeAt ??= now; s.lastLoud = now; }
  if (s.spokeAt === null) return now - s.startedAt >= QUIET.nothing;
  return now - s.lastLoud >= QUIET.after || now - s.spokeAt >= QUIET.most;
}

/** Watches the live microphone and calls back once when he has stopped. Returns the way to stop watching. Where the page has no audio
 *  reader the cap alone ends it. `onLevel` drives the bars on the button. `spoke` says whether a voice stood above the room at all
 *  (true when the room could not be read, so nothing said is ever thrown away for want of a meter), and `endedAt` is when it stopped. */
export function watchQuiet(stream: MediaStream, onQuiet: (heard: { spoke: boolean; endedAt: number }) => void, onLevel?: (v: number) => void): () => void {
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctx = w.AudioContext ?? w.webkitAudioContext;
  let over = false;
  const state = quietStart(Date.now());
  let read = false;
  const end = () => {
    if (over) return;
    over = true;
    onQuiet({ spoke: !read || state.spokeAt !== null, endedAt: read && state.spokeAt !== null ? state.lastLoud : Date.now() });
  };
  const cap = setTimeout(end, QUIET.nothing + QUIET.most);
  let ctx: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  try {
    if (Ctx) {
      ctx = new Ctx();
      void ctx.resume?.();
      const src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      timer = setInterval(() => {
        // A reader the phone has not let run says nothing about the room.
        if (ctx?.state !== "running") { state.startedAt = Date.now(); return; }
        read = true;
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += v * v;
        const level = Math.sqrt(sum / buf.length);
        onLevel?.(level);
        if (quietStep(state, level, Date.now())) end();
      }, 60);
    }
  } catch { /* the cap ends it */ }
  return () => { over = true; clearTimeout(cap); if (timer) clearInterval(timer); try { void ctx?.close(); } catch { /* already closed */ } };
}
