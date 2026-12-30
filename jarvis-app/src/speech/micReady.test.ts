// @vitest-environment jsdom
// KEEP THE MIC READY IS EACH PERSON'S OWN SWITCH (speech/micReady.ts): off until they turn it on, for their account on this phone, and it never
// opens a microphone the phone has not already allowed.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const hold = vi.hoisted(() => ({ opened: 0, released: 0 }));
vi.mock("./mic", () => ({ holdMic: () => { hold.opened++; return () => { hold.released++; }; } }));
const toast = vi.hoisted(() => ({ shown: [] as { message: string; actionLabel?: string; onAction?: () => void }[] }));
vi.mock("../shared/toast", () => ({ showToast: (t: { message: string }) => { toast.shown.push(t); } }));

import { keepMicReady, readMicReady, writeMicReady } from "./micReady";
import { offerMicReady } from "./micOffer";

const tick = () => new Promise((r) => setTimeout(r, 0));
const phoneSays = (state: string | null) => Object.defineProperty(navigator, "permissions", { configurable: true, value: state === null ? undefined : { query: async () => ({ state }) } });
const show = (v: "visible" | "hidden") => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); };

beforeEach(() => { localStorage.clear(); hold.opened = 0; hold.released = 0; toast.shown = []; show("visible"); });
afterEach(() => { phoneSays(null); });

describe("the switch", () => {
  it("is off for everyone until they turn it on, and off leaves no trace", () => {
    expect(readMicReady("u1")).toBe(false);
    writeMicReady("u1", true);
    expect(readMicReady("u1")).toBe(true);
    writeMicReady("u1", false);
    expect(readMicReady("u1")).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it("is one person's on one phone: another account here is still off, and nobody signed in has none", () => {
    writeMicReady("u1", true);
    expect(readMicReady("u2")).toBe(false);
    expect(readMicReady(null)).toBe(false);
    writeMicReady(null, true);
    expect(Object.keys(localStorage)).toEqual(["haigen.mic.ready.v1:u1"]);
  });
});

describe("what the switch does", () => {
  it("off: the microphone is never opened", async () => {
    phoneSays("granted");
    const stop = keepMicReady("u1");
    await tick();
    expect(hold.opened).toBe(0);
    stop();
  });

  it("on, and the phone has already said yes: open while the page is in front, let go the moment it is not, open again when he is back", async () => {
    phoneSays("granted");
    writeMicReady("u1", true);
    const stop = keepMicReady("u1");
    await tick();
    expect([hold.opened, hold.released]).toEqual([1, 0]);
    show("hidden");
    expect(hold.released).toBe(1);
    show("visible");
    await tick();
    expect(hold.opened).toBe(2);
    stop();
    expect(hold.released).toBe(2);
  });

  it("on, but the phone has not been asked, or said no, or will not say: it does not open, so the switch never raises the phone's own question", async () => {
    writeMicReady("u1", true);
    for (const state of ["prompt", "denied", null]) {
      phoneSays(state);
      const stop = keepMicReady("u1");
      await tick();
      expect(hold.opened).toBe(0);
      stop();
    }
  });

  it("turning it on or off takes effect at once, without leaving the page", async () => {
    phoneSays("granted");
    const stop = keepMicReady("u1");
    await tick();
    writeMicReady("u1", true);
    await tick();
    expect(hold.opened).toBe(1);
    writeMicReady("u1", false);
    expect(hold.released).toBe(1);
    stop();
  });
});

describe("the switch is offered once, where it is needed", () => {
  it("their tap turns it on, what that means is said at once, and Undo turns it off", () => {
    offerMicReady("u1");
    expect(toast.shown).toHaveLength(1);
    expect([toast.shown[0]!.message, toast.shown[0]!.actionLabel]).toEqual(["Keep the Mic Ready to Catch Your First Word", "Turn On"]);
    expect(readMicReady("u1")).toBe(false); // offered is not on
    toast.shown[0]!.onAction!();
    expect(readMicReady("u1")).toBe(true);
    expect([toast.shown[1]!.message, toast.shown[1]!.actionLabel]).toEqual(["Mic Stays Open While Chat Is Up", "Undo"]);
    toast.shown[1]!.onAction!();
    expect(readMicReady("u1")).toBe(false);
  });

  it("is never offered twice to the same account on this phone, never to somebody who has it on, and never to nobody", () => {
    offerMicReady("u1");
    offerMicReady("u1");
    expect(toast.shown).toHaveLength(1);
    writeMicReady("u2", true);
    offerMicReady("u2");
    offerMicReady(null);
    expect(toast.shown).toHaveLength(1);
    offerMicReady("u3");
    expect(toast.shown).toHaveLength(2);
  });
});
