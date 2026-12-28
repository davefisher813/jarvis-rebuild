import { describe, it, expect, vi } from "vitest";
import { CUT_MOST, setAgainWaits, stepAgain, stepHeard, worthAgain } from "./again";
import { AIProviderError } from "./providerFailure";

// A REQUEST THAT DIED ON THE WAY IS ASKED AGAIN (Dave, 26 December 2026). Only what a second try can fix.
describe("worthAgain", () => {
  it("a request the phone dropped, and a service busy for a moment, are worth another try", () => {
    for (const m of ["Load failed", "Failed to fetch", "The network connection was lost.", "NetworkError when attempting to fetch resource."]) expect(worthAgain(new TypeError(m))).toBe(true);
    expect(worthAgain(new Error("AI request failed (503)"))).toBe(true);
    expect(worthAgain(new AIProviderError("AI_PROVIDER_BUSY"))).toBe(true);
  });
  it("what only a person can fix, and his own Stop, are final at once", () => {
    expect(worthAgain(new AIProviderError("AI_PROVIDER_CREDIT"))).toBe(false);
    expect(worthAgain(new AIProviderError("AI_PROVIDER_AUTH"))).toBe(false);
    expect(worthAgain(new Error("AI request failed (400)"))).toBe(false);
    expect(worthAgain(Object.assign(new Error("Stopped"), { name: "AbortError" }))).toBe(false);
    expect(worthAgain(new Error("anything else"))).toBe(false);
  });
});

describe("stepAgain", () => {
  it("asks again until it answers, and gives the answer", async () => {
    const ask = vi.fn().mockRejectedValueOnce(new TypeError("Load failed")).mockRejectedValueOnce(new TypeError("Load failed")).mockResolvedValueOnce("ok");
    expect(await stepAgain(ask, undefined, [0, 0, 0])).toBe("ok");
    expect(ask).toHaveBeenCalledTimes(3);
  });
  it("throws the last failure as it was when every try fails", async () => {
    const ask = vi.fn().mockRejectedValue(new TypeError("Load failed"));
    await expect(stepAgain(ask, undefined, [0, 0])).rejects.toThrow("Load failed");
    expect(ask).toHaveBeenCalledTimes(3);
  });
  it("does not ask again for a failure another try cannot fix", async () => {
    const ask = vi.fn().mockRejectedValue(new AIProviderError("AI_PROVIDER_CREDIT"));
    await expect(stepAgain(ask, undefined, [0, 0, 0])).rejects.toBeInstanceOf(AIProviderError);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it("a stop during the wait ends it, and nothing more is asked", async () => {
    const stop = new AbortController();
    const ask = vi.fn().mockRejectedValue(new TypeError("Load failed"));
    const run = stepAgain(ask, stop.signal, [60_000]);
    await Promise.resolve();
    stop.abort();
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    expect(ask).toHaveBeenCalledTimes(1);
  });
});

describe("an answer he reads as it is written, asked for again", () => {
  const drops = async (words?: (t: string) => void) => { words?.("The plumber is boo"); throw new TypeError("Load failed"); };
  it("what was heard of the try that died is taken back, and the next one is asked for whole", async () => {
    setAgainWaits([0]);
    const told: string[] = [], how: boolean[] = [];
    const ask = (words?: (t: string) => void) => { how.push(!!words); return how.length === 1 ? drops(words) : Promise.resolve("The plumber is booked."); };
    expect(await stepHeard(ask, (t) => told.push(t))).toBe("The plumber is booked.");
    expect(told).toEqual(["The plumber is boo", ""]);
    expect(how).toEqual([true, false]);
  });
  it("his own Stop keeps what he was reading", async () => {
    const stop = new AbortController(), told: string[] = [];
    await expect(stepHeard(async (words) => { words?.("The plumber is booked."); stop.abort(); throw Object.assign(new Error("Stopped"), { name: "AbortError" }); }, (t) => told.push(t), stop.signal)).rejects.toThrow("Stopped");
    expect(told).toEqual(["The plumber is booked."]);
  });
  it("cut off in pieces time after time, it is asked for whole from then on; a busy AI is not that", async () => {
    setAgainWaits([]);
    for (let i = 0; i < CUT_MOST + 1; i++) await stepHeard(async () => { throw new AIProviderError("AI_PROVIDER_BUSY"); }, () => {}).catch(() => undefined);
    const how: boolean[] = [], ask = (words?: (t: string) => void) => { how.push(!!words); return drops(words); };
    for (let i = 0; i < CUT_MOST + 1; i++) await stepHeard(ask, () => {}).catch(() => undefined);
    expect(how).toEqual([...Array.from({ length: CUT_MOST }, () => true), false]);
  });
});
