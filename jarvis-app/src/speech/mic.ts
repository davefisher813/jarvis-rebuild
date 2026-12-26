// THE ONE MICROPHONE (Dave, 25 December 2026, through Alfred: "when he starts talking, the first word or two gets cut off unless he waits. He wants
// that delay gone entirely. People just talk and it captures everything from the first sound.").
//
// Why the first word went: the microphone was asked for AFTER the tap, the page said Listening before the phone had opened it, and nothing was kept
// until a recorder had been built on top. No code can bring back a sound made before the microphone was open. So:
//   - the microphone is opened at the first touch of the button (the hook's `ready`), not when the finger lifts
//   - the moment it is open its samples are kept, whatever else is still being set up (no recorder, engine or network is waited for)
//   - while it is open and nobody is recording, the last half second is always in hand (`PREROLL_MS`), in memory only: a recording that begins takes
//     that half second with it, so a word begun just before the tap is whole. It is written nowhere and sent nowhere until he records.
//   - a microphone that is open with NO touch at all is a power of its own, and it is the user's switch (speech/micReady.ts), off until they turn it on
//
// What is kept is plain samples (speech/pcm.ts). The phone's own recorder runs beside it on the same microphone as a second copy: if the samples
// did not flow (a phone that would not start the audio reader), the recorder's clip is what goes up, exactly as before this file existed.
import { KEPT_RATE, Resampler, joined } from "./pcm";
import { recordStream, recordingSupported, type Recording } from "./recorder";
import { MAX_RECORD_SECONDS } from "./wire";

/** How much is in hand from before he reached for the button (ms). Half a second: a first word begun as the finger comes down is whole. A recording
 *  takes that and the touch itself along, and no more of the room than that. */
export const PREROLL_MS = 500;
/** One block of samples is this long (ms). */
export const BLOCK_MS = 20;
/** The samples may begin this long (ms) after the microphone opened and still be the copy that is used. */
const LATE_MOST_MS = 120;
/** A touch that no tap follows lets the microphone go after this (ms). */
export const TOUCH_HOLD_MS = 1_500;

// Runs on the audio thread: hands the page the microphone's samples a block at a time.
const TAP = `class HaigenTap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(Math.round(sampleRate * ${BLOCK_MS / 1000})); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) for (let i = 0; i < ch.length; i++) {
      this.buf[this.n++] = ch[i];
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice()); this.n = 0; }
    }
    return true;
  }
}
registerProcessor("haigen-tap", HaigenTap);`;

type Ctx = AudioContext;
const ctxCtor = (): (new (o?: AudioContextOptions) => Ctx) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: new (o?: AudioContextOptions) => Ctx; webkitAudioContext?: new (o?: AudioContextOptions) => Ctx };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
};

/** The page's audio reader, made once and put to sleep between uses, so a second recording does not pay to build it again. */
let reader: { ctx: Ctx; tap: Promise<boolean> } | null = null;
function readerFor(): { ctx: Ctx; tap: Promise<boolean> } | null {
  if (reader && reader.ctx.state !== "closed") return reader;
  const C = ctxCtor();
  if (!C) return null;
  let ctx: Ctx;
  try { ctx = new C({ latencyHint: "interactive" }); } catch { try { ctx = new C(); } catch { return null; } }
  let tap: Promise<boolean> = Promise.resolve(false);
  if (ctx.audioWorklet && typeof ctx.audioWorklet.addModule === "function" && typeof URL.createObjectURL === "function") {
    const url = URL.createObjectURL(new Blob([TAP], { type: "application/javascript" }));
    tap = ctx.audioWorklet.addModule(url).then(() => true, () => false).finally(() => URL.revokeObjectURL(url));
  }
  reader = { ctx, tap };
  return reader;
}

interface Open {
  stream: MediaStream;
  nodes: AudioNode[];
  /** The last PREROLL_MS + TOUCH_HOLD_MS, oldest first. Only while nobody records. */
  ring: Int16Array[];
  take: Running | null;
  /** How many are keeping it open without recording (a touch, the user's switch). */
  holds: number;
  /** When the first sample came (ms on the page's clock), or null while none has. */
  flowingAt: number | null;
  closed: boolean;
}
let mic: Open | null = null;
let opening: Promise<Open> | null = null;
const watchers = new Set<() => void>();
const tell = () => { for (const w of watchers) w(); };

/** Is the microphone open now, and are its samples flowing? For the page to say so truthfully. */
export const micState = (): { open: boolean; flowing: boolean } => ({ open: !!mic && !mic.closed, flowing: !!mic && !mic.closed && mic.flowingAt !== null });
export function watchMic(f: () => void): () => void { watchers.add(f); return () => { watchers.delete(f); }; }

const mark = (name: string) => { try { performance.mark("haigen-voice-" + name); } catch { /* no clock: nothing is measured */ } };

function onBlock(m: Open, block: Int16Array): void {
  if (m.closed) return;
  if (m.flowingAt === null) { m.flowingAt = performance.now() - BLOCK_MS; mark("flowing"); tell(); }
  const t = m.take;
  if (t) { t.blocks.push(block); t.n += block.length; t.onBlock?.(block); return; }
  m.ring.push(block);
  while (m.ring.length > (PREROLL_MS + TOUCH_HOLD_MS) / BLOCK_MS) m.ring.shift();
}

async function wire(m: Open): Promise<void> {
  const r = readerFor();
  if (!r) return;
  const { ctx } = r;
  try {
    if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise((go) => setTimeout(go, 400))]);
    if (m.closed) return;
    const src = ctx.createMediaStreamSource(m.stream);
    const down = new Resampler(ctx.sampleRate, KEPT_RATE);
    // The reader is only run by a phone when it leads somewhere, so it leads to the speaker through a gain of nothing.
    const mute = ctx.createGain();
    mute.gain.value = 0;
    mute.connect(ctx.destination);
    let node: AudioNode;
    if (await r.tap && !m.closed) {
      const w = new AudioWorkletNode(ctx, "haigen-tap", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit" });
      w.port.onmessage = (e: MessageEvent<Float32Array>) => onBlock(m, down.push(e.data));
      node = w;
    } else {
      if (m.closed || typeof ctx.createScriptProcessor !== "function") return;
      // An older phone: the same samples, read on the page's own thread.
      const size = 1024, sp = ctx.createScriptProcessor(size, 1, 1);
      const per = Math.round(ctx.sampleRate * BLOCK_MS / 1000);
      let buf = new Float32Array(per), n = 0;
      sp.onaudioprocess = (e) => {
        const ch = e.inputBuffer.getChannelData(0);
        for (let i = 0; i < ch.length; i++) { buf[n++] = ch[i]!; if (n === per) { onBlock(m, down.push(buf)); buf = new Float32Array(per); n = 0; } }
      };
      node = sp;
    }
    src.connect(node);
    node.connect(mute);
    m.nodes = [src, node, mute];
  } catch { /* no samples: the recorder beside it is the copy that is used */ }
}

function close(m: Open): void {
  if (m.closed) return;
  m.closed = true;
  for (const n of m.nodes) { try { n.disconnect(); } catch { /* already apart */ } }
  for (const t of m.stream.getTracks()) { try { t.onended = null; t.stop(); } catch { /* already stopped */ } }
  m.ring = [];
  if (mic === m) mic = null;
  // Asleep, not closed: the next recording wakes it. Asleep it holds no audio session, so his music is his again.
  try { if (reader && reader.ctx.state === "running") void reader.ctx.suspend(); } catch { /* it sleeps when the phone says */ }
  tell();
}
const letGo = (m: Open) => { if (!m.take && m.holds <= 0) close(m); };

/** Opens the microphone, or hands back the one that is open. Rejects with the browser's own error name. */
function acquire(): Promise<Open> {
  if (mic && !mic.closed) return Promise.resolve(mic);
  if (opening) return opening;
  mark("ask");
  // The audio reader is built while the phone is still opening the microphone, so the first sample is not kept waiting for it.
  readerFor();
  const mine = opening = navigator.mediaDevices.getUserMedia({
    // The phone's own cleaning, asked for by name: his voice over the room, and the app's own voice kept out of it.
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  }).then((stream) => {
    mark("open");
    const m: Open = { stream, nodes: [], ring: [], take: null, holds: 0, flowingAt: null, closed: false };
    mic = m;
    // A phone call, Siri or a headset taken out took the microphone: what was said up to then is finished and kept.
    for (const t of stream.getTracks()) t.onended = () => { const run = m.take; close(m); run?.lost(); };
    void wire(m);
    tell();
    return m;
  }).finally(() => { if (opening === mine) opening = null; });
  return mine;
}

/** Keeps the microphone open without recording, so the half second before a tap is in hand. Returns the way to let it go. A refused or missing
 *  microphone is not said here: the recording that follows says it. */
export function holdMic(): () => void {
  let done = false, got: Open | null = null;
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return () => {};
  acquire().then((m) => { if (done) { letGo(m); return; } got = m; m.holds++; }, () => undefined);
  return () => {
    if (done) return;
    done = true;
    if (got) { got.holds--; letGo(got); }
  };
}

interface Running {
  blocks: Int16Array[];
  n: number;
  onBlock: ((b: Int16Array) => void) | undefined;
  lost: () => void;
}

export interface Take {
  /** The live microphone, for a level meter. */
  stream: MediaStream;
  /** How much of what it holds is from before it began (ms). */
  prerollMs: number;
  /** Samples kept so far (16 kHz). */
  count: () => number;
  /** Are samples flowing? False on a page with no audio reader: then the recorder's clip is all there is. */
  flowing: () => boolean;
  /** Samples from..to (16 kHz, 16-bit). */
  slice: (from: number, to?: number) => Int16Array;
  /** Ends it. `pcm` is everything from `from` on when the samples flowed for the whole of it, else null and `clip` is the recorder's copy. */
  stop: (from?: number) => Promise<{ pcm: Int16Array | null; clip: Blob | null }>;
  /** Ends it and throws it away. */
  cancel: () => void;
}

export interface TakeOpts {
  /** Take the half second in hand along. Never while the app itself is speaking: its own voice is not his. */
  preroll?: boolean;
  /** When his finger came down (the page's clock, ms). The half second is counted back from then, so a slow press costs none of it. Absent: from now. */
  since?: number;
  /** Every block as it comes, the ones in hand first. */
  onBlock?: (block: Int16Array) => void;
  /** It ended without him: the time ran out, or the phone took the microphone. */
  onAutoStop?: () => void;
  maxSeconds?: number;
  /** Asked the moment the microphone is open: is this recording still wanted? He may have tapped again while the phone was asking. */
  wanted?: () => boolean;
}

const appSpeaking = (): boolean => { try { return typeof speechSynthesis !== "undefined" && speechSynthesis.speaking; } catch { return false; } };

/** Starts a recording on the one microphone, opening it if it is not open. Rejects with the browser's own error name ("NotAllowedError"). */
export async function beginTake(opts: TakeOpts = {}): Promise<Take> {
  const m = await acquire();
  if (opts.wanted && !opts.wanted()) { letGo(m); throw new DOMException("Not wanted any more", "AbortError"); }
  if (m.take) throw new DOMException("The microphone is recording", "InvalidStateError");
  const began = performance.now();
  mark("begin");
  // The half second before the touch, and the touch: that many of the newest blocks, and not one older.
  const reach = PREROLL_MS + Math.max(0, Math.min(TOUCH_HOLD_MS, began - (opts.since ?? began)));
  const head = opts.preroll && !appSpeaking() ? m.ring.slice(-Math.ceil(reach / BLOCK_MS)) : [];
  m.ring = [];
  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run: Running = {
    blocks: [...head], n: head.reduce((n, b) => n + b.length, 0), onBlock: opts.onBlock,
    lost: () => { if (!over) opts.onAutoStop?.(); },
  };
  const prerollMs = Math.round(run.n / KEPT_RATE * 1000);
  /** Samples were already flowing when it began. If not, how late they start is measured at the end. */
  const flowed = m.flowingAt !== null;
  m.take = run;
  // The second copy: the phone's own recorder on the same microphone, from this moment.
  let spare: Recording | null = null;
  if (recordingSupported()) { try { spare = recordStream(m.stream, { keepOpen: true }); } catch { spare = null; } }
  for (const b of head) opts.onBlock?.(b);
  timer = setTimeout(() => { if (!over) opts.onAutoStop?.(); }, (opts.maxSeconds ?? MAX_RECORD_SECONDS) * 1000);
  const end = () => { over = true; clearTimeout(timer); run.onBlock = undefined; if (m.take === run) m.take = null; };
  return {
    stream: m.stream,
    prerollMs,
    count: () => run.n,
    flowing: () => m.flowingAt !== null,
    slice: (from, to) => joined(run.blocks).subarray(from, to),
    stop: async (from = 0) => {
      if (over) return { pcm: null, clip: null };
      end();
      const clip = spare ? await spare.stop() : null;
      letGo(m);
      // Whole, or not used: samples that began late or broke off would be a recording with a hole in it, and the recorder's copy has none.
      const wallMs = performance.now() - began + prerollMs, heardMs = run.n / KEPT_RATE * 1000;
      // On a microphone that was only just opened, the recorder starts with it and the samples a moment after. If that moment was long, the
      // recorder's copy has the start of what he said and the samples do not.
      const late = flowed || m.flowingAt === null ? 0 : m.flowingAt - began;
      const whole = run.n > 0 && heardMs >= wallMs * 0.9 - 400 && late <= LATE_MOST_MS;
      return { pcm: from > 0 || whole || !clip ? (run.n > from ? joined(run.blocks).subarray(from) : null) : null, clip };
    },
    cancel: () => { if (over) return; end(); spare?.cancel(); letGo(m); },
  };
}

/** Can this page keep samples at all? */
export function micSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function"
    && (recordingSupported() || ctxCtor() !== null);
}

/** Tests only: a page that has opened nothing. */
export function forgetMic(): void { if (mic) close(mic); mic = null; opening = null; reader = null; watchers.clear(); }
