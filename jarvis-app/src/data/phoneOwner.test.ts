// @vitest-environment jsdom
// 10/10 ITEM 29 (Astra): "Use two accounts ... Attempt cross-access through every channel. Zero leaks." The roster below is the audit's:
// every key that holds a person's work or words with no account in its name. Planted for A, then B signs in on the same phone.
import { describe, it, expect, beforeEach } from "vitest";
import { UNOWNED_FAMILIES, UNOWNED_KEYS, arrive, forgetTab } from "./phoneOwner";

beforeEach(() => { localStorage.clear(); forgetTab(); });
const every = [...UNOWNED_KEYS, ...UNOWNED_FAMILIES.map((f) => f + "x")];

describe("two accounts on one phone", () => {
  it("B reads none of what A left, and A finds all of it again, untouched", () => {
    expect(arrive("A")).toBe("ok");
    for (const k of every) localStorage.setItem(k, "A's " + k);
    localStorage.setItem("jarvis.appearance", "dark"); // a device preference stays where it is

    forgetTab(); // B signs in after a reload or on another day
    expect(arrive("B")).toBe("ok");
    for (const k of every) expect(localStorage.getItem(k), k).toBeNull();
    expect(localStorage.getItem("jarvis.appearance")).toBe("dark");
    localStorage.setItem("jarvis.health.pending.v1", "B's log");

    forgetTab();
    arrive("A");
    for (const k of every) expect(localStorage.getItem(k), k).toBe("A's " + k);

    forgetTab();
    arrive("B");
    expect(localStorage.getItem("jarvis.health.pending.v1")).toBe("B's log");
    expect(localStorage.getItem("jarvis.mail.outbox.v1")).toBeNull();
  });

  it("the same account signing out and in again loses nothing and reloads nothing", () => {
    arrive("A");
    localStorage.setItem("jarvis.gym.live.v1", "mid-workout");
    expect(arrive("A")).toBe("ok");
    expect(arrive("A")).toBe("ok");
    expect(localStorage.getItem("jarvis.gym.live.v1")).toBe("mid-workout");
  });

  it("another account in the same tab means a reload, because the app's memory is still the last one's", () => {
    arrive("A");
    localStorage.setItem("jarvis.mail.outbox.v1", "held mail");
    expect(arrive("B")).toBe("reload");
    // Already set aside before the reload, so nothing can read it in between.
    expect(localStorage.getItem("jarvis.mail.outbox.v1")).toBeNull();
  });

  it("the first run on a phone that has never been stamped takes what is there as this account's", () => {
    localStorage.setItem("jarvis.gym.pending.v1", "a workout");
    expect(arrive("A")).toBe("ok");
    expect(localStorage.getItem("jarvis.gym.pending.v1")).toBe("a workout");
  });
});
