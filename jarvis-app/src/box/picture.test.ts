// @vitest-environment jsdom
// A photo that lies on its side is found by its own note (box/picture.ts). The note goes before the photo is uploaded, so missing it sends the photo sideways.
import { afterEach, describe, expect, it, vi } from "vitest";
import { orientationOf, readyToSend } from "./picture";

/** A JPEG's first bytes: the start, any other segments, then the note, in either byte order. */
const jpeg = (turn: number, small: boolean, before: number[] = []) => {
  const w = (n: number) => (small ? [n & 255, n >> 8] : [n >> 8, n & 255]), l = (n: number) => (small ? [n, 0, 0, 0] : [0, 0, 0, n]);
  const note = [0x45, 0x78, 0x69, 0x66, 0, 0, ...(small ? [0x49, 0x49] : [0x4d, 0x4d]), ...w(42), ...l(8), ...w(2),
    ...w(0x010f), ...w(2), ...l(1), ...l(0), ...w(0x0112), ...w(3), ...l(1), ...w(turn), 0, 0, ...l(0)];
  return new Uint8Array([0xff, 0xd8, ...before, 0xff, 0xe1, 0, note.length + 2, ...note, 0xff, 0xda, 0, 2]);
};

describe("which way up a photo is", () => {
  it("reads the note in both byte orders, and past what stands before it", () => {
    expect(orientationOf(jpeg(6, true))).toBe(6);
    expect(orientationOf(jpeg(8, false))).toBe(8);
    expect(orientationOf(jpeg(3, true, [0xff, 0xe0, 0, 4, 1, 2]))).toBe(3);
    expect(orientationOf(jpeg(1, false))).toBe(1);
  });
  it("takes anything it cannot read as upright, and never throws on a file cut short", () => {
    expect(orientationOf(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(1);
    expect(orientationOf(new Uint8Array())).toBe(1);
    expect(orientationOf(jpeg(9, true))).toBe(1);
    const whole = jpeg(6, true);
    for (let n = 0; n < whole.length; n++) expect(() => orientationOf(whole.slice(0, n))).not.toThrow();
  });
});

// jsdom's File has no arrayBuffer(); give it the one the browser has.
const file = (bytes: Uint8Array, name: string, type: string): File => {
  const f = new File([bytes as BlobPart], name, { type });
  Object.defineProperty(f, "arrayBuffer", { value: () => Promise.resolve(bytes.slice().buffer) });
  return f;
};
const image = (answer: (i: { onerror?: () => void }) => void) => vi.stubGlobal("Image", class { onload?: () => void; onerror?: () => void; set src(_: string) { answer(this); } });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("what goes up", () => {
  it("a small screenshot goes as it is, never drawn again", async () => {
    const drawn = vi.fn();
    image(drawn);
    expect(await readyToSend(file(new Uint8Array([1, 2, 3]), "Screen.png", "image/png"))).toMatchObject({ name: "Screen.png", size: 3 });
    expect(drawn).not.toHaveBeenCalled();
  });
  it("a photo that cannot be drawn goes as it came, and so does one the phone never answers about: a send does not wait on it", async () => {
    const lying = jpeg(6, true), photo = () => file(lying, "IMG_1.JPG", "image/jpeg");
    image((i) => queueMicrotask(() => i.onerror?.()));
    expect(await readyToSend(photo())).toMatchObject({ name: "IMG_1.JPG", size: lying.length });
    vi.useFakeTimers();
    image(() => {});
    const going = readyToSend(photo());
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await going).toMatchObject({ name: "IMG_1.JPG", size: lying.length });
  });
});
