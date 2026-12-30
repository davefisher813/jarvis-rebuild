// THE SAMPLES (speech, 26 December 2026). What the microphone hears is kept as plain numbers, 16,000 a second, one channel, 16 bits: what a speech
// model reads, and small enough to hold a long recording in memory. Everything here is arithmetic and nothing else, so it can be tested without a
// microphone: the change of rate, the file a transcriber takes (WAV), the bytes a live engine takes, and how loud a stretch is.

/** The rate every kept sample is at. */
export const KEPT_RATE = 16_000;

/** One low-pass filter for a change of rate downward: a windowed sinc, cut just under half the new rate, so an S or an F does not fold back as noise. */
function lowPass(from: number, to: number): Float32Array {
  const cut = (Math.min(from, to) / 2) * 0.92 / from; // as a part of the incoming rate
  const taps = 2 * Math.ceil(2.5 * from / Math.min(from, to)) * 4 + 1;
  const mid = (taps - 1) / 2, h = new Float32Array(taps);
  let sum = 0;
  for (let i = 0; i < taps; i++) {
    const x = i - mid;
    const sinc = x === 0 ? 2 * cut : Math.sin(2 * Math.PI * cut * x) / (Math.PI * x);
    h[i] = sinc * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (taps - 1)));
    sum += h[i]!;
  }
  for (let i = 0; i < taps; i++) h[i]! /= sum;
  return h;
}

/** Changes the rate of a stream handed over a block at a time. It remembers the end of the last block, so the seams cannot be heard. */
export class Resampler {
  private readonly step: number;
  private readonly h: Float32Array | null;
  private tail: Float32Array;
  /** Where the next output sample falls, counted in incoming samples from the start of `tail`. */
  private at: number;

  constructor(readonly from: number, readonly to: number) {
    this.step = from / to;
    this.h = from > to ? lowPass(from, to) : null;
    const keep = this.h ? this.h.length : 2;
    this.tail = new Float32Array(keep);
    this.at = keep - 1;
  }

  /** The block at the new rate, as 16-bit samples. */
  push(block: Float32Array): Int16Array {
    if (this.from === this.to) return toInt16(block);
    const keep = this.tail.length;
    const all = new Float32Array(keep + block.length);
    all.set(this.tail);
    all.set(block, keep);
    const out: number[] = [];
    const h = this.h;
    let at = this.at;
    if (h) {
      // Each output sample is the filter laid over the incoming samples around its place.
      const half = (h.length - 1) / 2;
      for (; at + half < all.length; at += this.step) {
        const c = Math.round(at);
        let v = 0;
        for (let k = 0; k < h.length; k++) v += h[k]! * (all[c - half + k] ?? 0);
        out.push(v);
      }
    } else {
      for (; at + 1 < all.length; at += this.step) {
        const i = Math.floor(at), f = at - i;
        out.push(all[i]! * (1 - f) + all[i + 1]! * f);
      }
    }
    this.tail = all.slice(all.length - keep);
    this.at = at - (all.length - keep);
    return toInt16(out);
  }
}

export function toInt16(f: ArrayLike<number>): Int16Array {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const v = Math.max(-1, Math.min(1, f[i]!));
    out[i] = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
  }
  return out;
}

/** Blocks of samples as one. */
export function joined(blocks: readonly Int16Array[]): Int16Array {
  let n = 0;
  for (const b of blocks) n += b.length;
  const out = new Int16Array(n);
  let at = 0;
  for (const b of blocks) { out.set(b, at); at += b.length; }
  return out;
}

/** The samples as a WAV file: 44 bytes of header, then the numbers as they are. Every transcriber reads it. */
export function wavOf(samples: Int16Array, rate = KEPT_RATE): Blob {
  const head = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) head.setUint8(at + i, s.charCodeAt(i)); };
  const bytes = samples.length * 2;
  text(0, "RIFF"); head.setUint32(4, 36 + bytes, true); text(8, "WAVE");
  text(12, "fmt "); head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
  head.setUint32(24, rate, true); head.setUint32(28, rate * 2, true); head.setUint16(32, 2, true); head.setUint16(34, 16, true);
  text(36, "data"); head.setUint32(40, bytes, true);
  const body = new Uint8Array(bytes), view = new DataView(body.buffer);
  for (let i = 0; i < samples.length; i++) view.setInt16(i * 2, samples[i]!, true);
  return new Blob([head.buffer, body.buffer], { type: "audio/wav" });
}

/** Bytes of WAV for this many samples. */
export const wavBytes = (samples: number): number => 44 + samples * 2;

/** The samples as the letters a live engine takes: little-endian bytes, base64. */
export function base64Of(samples: Int16Array): string {
  const b = new Uint8Array(samples.length * 2), view = new DataView(b.buffer);
  for (let i = 0; i < samples.length; i++) view.setInt16(i * 2, samples[i]!, true);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** How loud a block is, 0 to 1 (root mean square). */
export function levelOf(samples: Int16Array, from = 0, to = samples.length): number {
  if (to <= from) return 0;
  let sum = 0;
  for (let i = from; i < to; i++) { const v = samples[i]! / 32768; sum += v * v; }
  return Math.sqrt(sum / (to - from));
}
