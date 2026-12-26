// THE SAMPLES (speech/pcm.ts): what the microphone hears, at the rate the recording is kept at, and the file that goes up.
import { describe, it, expect } from "vitest";
import { KEPT_RATE, Resampler, base64Of, joined, levelOf, toInt16, wavBytes, wavOf } from "./pcm";

const tone = (hz: number, rate: number, seconds: number, amp = 0.5) => Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / rate));
const rms = (s: Int16Array, from = 0, to = s.length) => levelOf(s, from, to);

describe("the microphone's rate becomes the kept rate", () => {
  for (const from of [48_000, 44_100]) {
    it(`a second at ${from} is a second at 16000, fed in the phone's own small blocks, and a voice's pitch is kept`, () => {
      const r = new Resampler(from, KEPT_RATE), src = tone(440, from, 1), out: Int16Array[] = [];
      for (let i = 0; i < src.length; i += 128) out.push(r.push(src.subarray(i, i + 128)));
      const all = joined(out);
      expect(Math.abs(all.length - KEPT_RATE)).toBeLessThan(40);
      // The level of a sine at half scale is 0.354; the filter's ends aside.
      expect(rms(all, 400, all.length - 400)).toBeGreaterThan(0.33);
      expect(rms(all, 400, all.length - 400)).toBeLessThan(0.37);
      // 440 Hz: 880 crossings of zero a second.
      let cross = 0;
      for (let i = 401; i < all.length - 400; i++) if ((all[i - 1]! < 0) !== (all[i]! < 0)) cross++;
      expect(Math.abs(cross - 880 * (all.length - 800) / KEPT_RATE)).toBeLessThan(6);
    });
  }

  it("what a recording at 16000 cannot hold is taken out, not folded down into the voice", () => {
    const r = new Resampler(48_000, KEPT_RATE);
    const out = r.push(tone(11_000, 48_000, 0.5));
    expect(rms(out, 200, out.length - 200)).toBeLessThan(0.02);
  });

  it("the same rate passes through untouched, and going up (to the live session's rate) keeps the length", () => {
    const same = new Resampler(KEPT_RATE, KEPT_RATE).push(Float32Array.from([0, 0.5, -0.5, 1]));
    expect([...same]).toEqual([0, 16384, -16384, 32767]);
    const up = new Resampler(KEPT_RATE, 24_000), out: Int16Array[] = [];
    const src = tone(300, KEPT_RATE, 1);
    for (let i = 0; i < src.length; i += 320) out.push(up.push(src.subarray(i, i + 320)));
    expect(Math.abs(joined(out).length - 24_000)).toBeLessThan(8);
  });
});

describe("the file that goes up", () => {
  it("is a plain wave file: one channel, sixteen bits, its own length in its header", async () => {
    const s = toInt16(tone(200, KEPT_RATE, 0.25));
    const blob = wavOf(s);
    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(wavBytes(s.length));
    const v = new DataView(await blob.arrayBuffer());
    const word = (at: number) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));
    expect([word(0), word(8), word(12), word(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect([v.getUint16(20, true), v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true), v.getUint32(40, true)]).toEqual([1, 1, KEPT_RATE, 16, s.length * 2]);
    expect(v.getInt16(44 + 2 * 10, true)).toBe(s[10]);
  });

  it("a minute of talk fits under the server's limit with room to spare", () => {
    expect(wavBytes(60 * KEPT_RATE)).toBeLessThan(3_000_000 * 0.7);
  });

  it("samples for the live session are base64 of their own bytes", () => {
    const s = Int16Array.from([1, -2, 300]);
    expect([...new Int16Array(Uint8Array.from(atob(base64Of(s)), (c) => c.charCodeAt(0)).buffer)]).toEqual([1, -2, 300]);
  });
});
