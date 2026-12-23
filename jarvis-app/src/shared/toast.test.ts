import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { UNDO_MS } from "../ai/brainMemory";
import { showToast, hideToast, subscribeToast, resetToasts, dismissForNavigation, TOAST_NAV_GRACE_MS, TOAST_MS, UNDO_TOAST_MS, type ToastState } from "./toast";

// SHARED-F-09 (2026-09-05), option A. The store held one toast and replacement
// was unconditional: bulk-delete twelve tasks ("Deleted 12 Tasks · Undo"), then
// a "Couldn't save · Check your connection" from an unrelated background write
// two seconds later, and the Undo for the twelve deletions was gone for good.
// There is no confirm step anywhere by design (SelectBar.tsx:22-25), so that
// toast IS the safety net.

const seen: Array<ToastState | null> = [];
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  resetToasts();
  seen.length = 0;
  stop = subscribeToast((t) => seen.push(t));
});
afterEach(() => { stop(); resetToasts(); vi.useRealTimers(); });

const undo = { message: "Deleted 12 Tasks", actionLabel: "Undo", onAction: () => {} };
const plain = { message: "Changes saved" };

describe("SHARED-F-09: a plain toast never eats an Undo", () => {
  it("holds a toast with no action behind one that has an action", () => {
    showToast(undo);
    showToast(plain);
    expect(seen.at(-1), "the Undo is still on screen").toEqual(undo);
  });

  it("shows the held one the moment the action toast expires", () => {
    showToast(undo, 5000);
    showToast(plain);
    vi.advanceTimersByTime(5000);
    expect(seen.at(-1), "the message is not thrown away, it waits").toEqual(plain);
  });

  it("shows it as soon as the action is taken, too", () => {
    showToast(undo);
    showToast(plain);
    hideToast(); // what tapping Undo does
    expect(seen.at(-1)).toEqual(plain);
  });

  it("keeps only the newest waiting message, not a pile of stale receipts", () => {
    showToast(undo);
    showToast({ message: "first" });
    showToast({ message: "second" });
    hideToast();
    expect(seen.at(-1)).toEqual({ message: "second" });
  });

  // The rules that must NOT change: an action toast still replaces anything,
  // including another action toast, and a plain toast still replaces a plain
  // toast. Only the one case is guarded.
  it("an action toast still replaces whatever is up", () => {
    showToast(plain);
    showToast(undo);
    expect(seen.at(-1)).toEqual(undo);
    const second = { message: "Deleted 1 Task", actionLabel: "Undo", onAction: () => {} };
    showToast(second);
    expect(seen.at(-1), "the newer Undo is the one that matters").toEqual(second);
  });

  it("a plain toast still replaces a plain toast", () => {
    showToast({ message: "one" });
    showToast({ message: "two" });
    expect(seen.at(-1)).toEqual({ message: "two" });
  });

  // And the held one runs its own clock, not the leftovers of the one before.
  it("the held toast gets its full time once it is shown", () => {
    showToast(undo, 5000);
    showToast(plain, 4000);
    vi.advanceTimersByTime(5000);
    expect(seen.at(-1)).toEqual(plain);
    vi.advanceTimersByTime(3999);
    expect(seen.at(-1)).toEqual(plain);
    vi.advanceTimersByTime(1);
    expect(seen.at(-1)).toBeNull();
  });
});

// J-08 (Dave, 2026-10-27): delete a row, delete another, tap Undo: only the SECOND came back, because the second Undo toast replaced the
// first. Each Undo now restores its own delete; the older one returns when the newer is taken or expires, for the time it has left.
describe("J-08: sequential Undo toasts keep every Undo", () => {
  const mk = (name: string) => { const fn = vi.fn(); return { fn, t: { message: `Deleted ${name}`, actionLabel: "Undo", onAction: fn } }; };

  it("taking the second Undo brings the first back, and taking that restores the first delete", () => {
    const a = mk("A"); const b = mk("B");
    showToast(a.t);
    vi.advanceTimersByTime(2000);
    showToast(b.t);
    expect(seen.at(-1)).toEqual(b.t);
    seen.at(-1)!.onAction!(); hideToast(); // the tap, as ToastHost does it
    expect(b.fn).toHaveBeenCalledTimes(1);
    expect(a.fn).not.toHaveBeenCalled();
    expect(seen.at(-1)).toEqual(a.t);
    seen.at(-1)!.onAction!(); hideToast();
    expect(a.fn).toHaveBeenCalledTimes(1);
    expect(seen.at(-1)).toBeNull();
  });

  it("the first Undo keeps only what was left of its own window, never a fresh one", () => {
    const a = mk("A"); const b = mk("B");
    showToast(a.t);                       // expires at 8000
    vi.advanceTimersByTime(3000);
    showToast(b.t);                       // expires at 11000
    hideToast();                          // B taken at 3000
    expect(seen.at(-1)).toEqual(a.t);
    vi.advanceTimersByTime(4999);
    expect(seen.at(-1)).toEqual(a.t);
    vi.advanceTimersByTime(1);            // 8000: A's own clock
    expect(seen.at(-1)).toBeNull();
  });

  it("an older Undo whose window has passed is not brought back", () => {
    const a = mk("A"); const b = mk("B");
    showToast(a.t);
    vi.advanceTimersByTime(6000);
    showToast(b.t);
    vi.advanceTimersByTime(UNDO_TOAST_MS);   // B runs out at 14000; A ran out at 8000
    expect(seen.at(-1)).toBeNull();
  });

  it("three deletes leave three Undos, newest first", () => {
    const a = mk("A"); const b = mk("B"); const c = mk("C");
    showToast(a.t); showToast(b.t); showToast(c.t);
    const order: string[] = [];
    for (let i = 0; i < 3; i++) { const t = seen.at(-1)!; order.push(t.message); t.onAction!(); hideToast(); }
    expect(order).toEqual(["Deleted C", "Deleted B", "Deleted A"]);
    expect(a.fn).toHaveBeenCalledTimes(1);
    expect(b.fn).toHaveBeenCalledTimes(1);
    expect(c.fn).toHaveBeenCalledTimes(1);
    expect(seen.at(-1)).toBeNull();
  });

  it("a plain toast still waits behind the whole chain", () => {
    const a = mk("A"); const b = mk("B");
    showToast(a.t); showToast(b.t); showToast(plain);
    hideToast();
    expect(seen.at(-1)).toEqual(a.t);
    hideToast();
    expect(seen.at(-1)).toEqual(plain);
  });

  it("leaving the screen drops the set-aside Undos too", () => {
    const a = mk("A"); const b = mk("B");
    showToast(a.t); showToast(b.t);
    vi.advanceTimersByTime(TOAST_NAV_GRACE_MS + 1);
    dismissForNavigation();
    expect(seen.at(-1)).toBeNull();
  });
});

// A TOAST BELONGS TO THE SCREEN IT WAS RAISED ON (Dave 2026-10-05). "Moved Rent to Tomorrow" rode along into the next tab
// and sat over a page it had nothing to do with, Undo and all.
describe("dismissForNavigation: a receipt does not follow you to another screen", () => {
  it("takes down a toast that has been up past the grace", () => {
    showToast({ message: "Moved Rent to Tomorrow" });
    vi.advanceTimersByTime(TOAST_NAV_GRACE_MS + 1);
    dismissForNavigation();
    expect(seen.at(-1)).toBeNull();
  });

  it("takes an Undo down too, because the screen it undoes is gone", () => {
    showToast(undo);
    vi.advanceTimersByTime(TOAST_NAV_GRACE_MS + 1);
    dismissForNavigation();
    expect(seen.at(-1)).toBeNull();
  });

  it("keeps a toast raised in the same gesture as the navigation", () => {
    showToast({ message: "Opened Waiting" });
    vi.advanceTimersByTime(TOAST_NAV_GRACE_MS - 1);
    dismissForNavigation();
    expect(seen.at(-1)).toEqual({ message: "Opened Waiting" });
  });

  it("drops a stale plain toast that was waiting behind an Undo, and shows nothing", () => {
    showToast(undo);
    showToast(plain);
    vi.advanceTimersByTime(TOAST_NAV_GRACE_MS + 1);
    dismissForNavigation();
    expect(seen.at(-1), "neither the Undo nor the held message survives").toBeNull();
  });

  it("is a no-op when nothing is showing", () => {
    const before = seen.length;
    dismissForNavigation();
    expect(seen.length).toBe(before);
  });
});

// The live audit of 2026-10-19: the Transaction Added Undo expired inside five seconds three times running. The standard is an Undo that
// is available for at least five seconds and genuinely usable, so a toast with an action lives the longer window by default.
describe("how long a toast lives", () => {
  it("a plain receipt is six seconds; an Undo is eight, and never less than five", () => {
    expect(TOAST_MS).toBe(6000);
    expect(UNDO_TOAST_MS).toBeGreaterThanOrEqual(8000);
    expect(UNDO_TOAST_MS).toBeGreaterThan(TOAST_MS);
    showToast(plain);
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(seen.at(-1)).toEqual(plain);
    vi.advanceTimersByTime(1);
    expect(seen.at(-1)).toBeNull();

    showToast(undo);
    vi.advanceTimersByTime(TOAST_MS + 1000);
    expect(seen.at(-1), "still tappable after the old five seconds").toEqual(undo);
    vi.advanceTimersByTime(UNDO_TOAST_MS - TOAST_MS - 1000);
    expect(seen.at(-1)).toBeNull();
  });

  it("an Undo toast and the Brain's filing window are the same number", () => {
    expect(UNDO_TOAST_MS).toBe(UNDO_MS);
  });

  it("a caller that names its own time keeps it", () => {
    showToast(undo, 3000);
    vi.advanceTimersByTime(3000);
    expect(seen.at(-1)).toBeNull();
  });
});

it("holds a save error through the receipt window and restores it after Undo",()=>{
  showToast(undo,5000);
  showToast({message:"Couldn't save. Check your connection and try again."});
  expect(seen.at(-1)).toEqual(undo);
  vi.advanceTimersByTime(5000+TOAST_MS+1);
  expect(seen.at(-1)).toEqual({message:"Couldn't save. Check your connection and try again.",error:true});
  hideToast();
  expect(seen.at(-1)).toBeNull();
});

// TOAST B, "Keep errors until resolved" (Dave, 22 December 2026: where a pick and the current app disagree, the pick wins.).
describe("an error stays until it is resolved", () => {
  const failed = { message: "Check Your Connection", error: true };
  it("the flag decides, whatever the first word is, and no clock takes it down", () => {
    showToast(failed);
    vi.advanceTimersByTime(60_000);
    expect(seen.at(-1)).toEqual(failed);
    dismissForNavigation();
    expect(seen.at(-1)).toEqual(failed);
    hideToast();
    expect(seen.at(-1)).toBeNull();
  });
  it("a newer message shows over it, and it comes back after", () => {
    showToast(failed);
    showToast(plain);
    expect(seen.at(-1)).toEqual(plain);
    vi.advanceTimersByTime(TOAST_MS);
    expect(seen.at(-1)).toEqual(failed);
  });
  it("one with its own action stays too, and the same failure twice is one message", () => {
    const retry = { ...failed, actionLabel: "Retry", onAction: () => {} };
    showToast(failed); showToast(retry);
    vi.advanceTimersByTime(60_000);
    expect(seen.at(-1)).toEqual(retry);
    hideToast();
    expect(seen.at(-1)).toBeNull();
  });
  it("waits behind a live Undo without losing an earlier error", () => {
    showToast(undo); showToast(failed); showToast({ message: "Another", error: true });
    hideToast();
    expect(seen.at(-1)?.message).toBe("Another");
    hideToast();
    expect(seen.at(-1)).toEqual(failed);
  });
});
