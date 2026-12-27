// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const resub = vi.fn(async () => "kept" as const);
vi.mock("../shared/webPush", () => ({ resubscribeIfNeeded: (...a: unknown[]) => resub(...(a as [])) }));
import { placeOf, takeTap, usePhonePings, TAP_FRESH_MS } from "./usePhonePings";
import { clearOwedThing, owedThing } from "./pingOwed";

describe("where an alert points", () => {
  it("is the Room or the Hub and nothing else", () => {
    expect(placeOf("/?open=room")).toBe("room");
    expect(placeOf("https://app.example/?open=hub&x=1")).toBe("hub");
    expect(placeOf("/?open=settings")).toBeNull();
    expect(placeOf("/")).toBeNull();
    expect(placeOf("javascript:alert(1)")).toBeNull();
  });
});

const ID = "11111111-1111-4111-8111-111111111111";

/** The worker's note of a tap, as the Cache API holds it: one entry, read once. */
function tapBox(note?: unknown) {
  let held: unknown = note;
  const deleted = vi.fn(async () => { held = undefined; return true; });
  const box = { match: vi.fn(async () => (held === undefined ? undefined : new Response(JSON.stringify(held)))), delete: deleted };
  vi.stubGlobal("caches", { open: vi.fn(async () => box) });
  return { leave: (n: unknown) => { held = n; }, deleted, holds: () => held };
}

describe("the phone's half of a ping", () => {
  let listeners: ((e: MessageEvent) => void)[];
  const say = (data: unknown) => listeners.forEach((l) => l({ data } as MessageEvent));
  const front = (state: "visible" | "hidden") => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  beforeEach(() => {
    resub.mockClear();
    clearOwedThing();
    listeners = [];
    vi.stubGlobal("navigator", { serviceWorker: { addEventListener: (_: string, fn: (e: MessageEvent) => void) => { listeners.push(fn); }, removeEventListener: (_: string, fn: (e: MessageEvent) => void) => { listeners = listeners.filter((l) => l !== fn); } } });
    window.history.replaceState(null, "", "/");
  });
  afterEach(() => { vi.unstubAllGlobals(); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" }); });

  it("signed in, it checks its registration once on open, with the live token and no dialog of its own", () => {
    const { rerender } = renderHook(({ t }: { t: string | undefined }) => usePhonePings(t, () => {}), { initialProps: { t: "jwt-1" } });
    expect(resub).toHaveBeenCalledTimes(1);
    rerender({ t: "jwt-2" });
    expect(resub).toHaveBeenCalledTimes(1);
    const deps = (resub.mock.calls[0] as unknown as [{ getToken: () => string | undefined }])[0];
    expect(deps.getToken()).toBe("jwt-2");
  });
  it("signed out, it does nothing", () => {
    renderHook(() => usePhonePings(undefined, () => {}));
    expect(resub).not.toHaveBeenCalled();
  });
  it("opened cold from an alert, it goes there and cleans the address", () => {
    window.history.replaceState(null, "", "/?open=room&keep=1");
    const open = vi.fn();
    renderHook(() => usePhonePings("jwt", open));
    expect(open).toHaveBeenCalledWith("room", null);
    expect(window.location.search).toBe("?keep=1");
  });
  it("already open, a tapped alert goes where it pointed; any other message is ignored", () => {
    const open = vi.fn();
    const { unmount } = renderHook(() => usePhonePings("jwt", open));
    say({ type: "jarvis:open", url: "/?open=hub" });
    say({ type: "jarvis:open", url: "/" });
    say({ type: "other", url: "/?open=room" });
    say(null);
    expect(open.mock.calls).toEqual([["hub", null]]);
    unmount();
    expect(listeners).toHaveLength(0);
  });

  // 27 December 2026, line 27 of his list: a notification opens the exact thing.
  describe("and the exact thing, in each state the app can be in", () => {
    it("closed: the address carries the id through the boot, the thing is owed before the place opens, and the address is cleaned", () => {
      window.history.replaceState(null, "", `/?open=room&what=message&id=${ID}&keep=1`);
      const seen: unknown[] = [];
      const open = vi.fn(() => { seen.push(owedThing()); });
      renderHook(() => usePhonePings("jwt", open));
      expect(open).toHaveBeenCalledWith("room", { kind: "message", id: ID });
      expect(seen[0]).toMatchObject({ kind: "message", id: ID });
      expect(window.location.search).toBe("?keep=1");
    });
    it("closed, and not signed in yet: nothing is opened or lost, and it lands the moment the phone's own sign-in is read", () => {
      window.history.replaceState(null, "", `/?open=hub&what=question&id=${ID}`);
      const open = vi.fn();
      const { rerender } = renderHook(({ t }: { t: string | undefined }) => usePhonePings(t, open), { initialProps: { t: undefined as string | undefined } });
      expect(open).not.toHaveBeenCalled();
      expect(window.location.search).toContain(ID);
      rerender({ t: "jwt" });
      expect(open).toHaveBeenCalledWith("hub", { kind: "question", id: ID });
      expect(window.location.search).toBe("");
    });
    it("open and in front: the worker's message names the thing, for every kind", () => {
      const open = vi.fn();
      renderHook(() => usePhonePings("jwt", open));
      say({ type: "jarvis:open", url: `/?open=room&what=message&id=${ID}`, at: 1 });
      say({ type: "jarvis:open", url: `/?open=hub&what=question&id=${ID}`, at: 2 });
      say({ type: "jarvis:open", url: `/?open=hub&what=request&id=${ID}`, at: 3 });
      say({ type: "jarvis:open", url: `/?open=hub&what=trouble&id=${ID}`, at: 4 });
      expect(open.mock.calls).toEqual([["room", { kind: "message", id: ID }], ["hub", { kind: "question", id: ID }], ["hub", { kind: "request", id: ID }], ["hub", { kind: "trouble", id: ID }]]);
      expect(owedThing()).toMatchObject({ kind: "trouble", id: ID });
    });
    it("an id that is not one, or a kind in the wrong place, still opens the place and owes nothing", () => {
      const open = vi.fn();
      renderHook(() => usePhonePings("jwt", open));
      say({ type: "jarvis:open", url: "/?open=room&what=message&id=<script>", at: 1 });
      say({ type: "jarvis:open", url: `/?open=room&what=request&id=${ID}`, at: 2 });
      expect(open.mock.calls).toEqual([["room", null], ["room", null]]);
      expect(owedThing()).toBeNull();
    });
    it("open but behind, and the window heard nothing: the worker's note of the tap is read when the app comes back to the front, once", async () => {
      const box = tapBox();
      const open = vi.fn();
      renderHook(() => usePhonePings("jwt", open));
      await waitFor(() => expect(box.deleted).not.toHaveBeenCalled());
      box.leave({ url: `/?open=room&what=message&id=${ID}`, at: Date.now() });
      front("hidden");
      expect(open).not.toHaveBeenCalled();
      front("visible");
      await waitFor(() => expect(open).toHaveBeenCalledWith("room", { kind: "message", id: ID }));
      expect(box.holds()).toBeUndefined();
      front("visible");
      await new Promise((r) => setTimeout(r, 0));
      expect(open).toHaveBeenCalledTimes(1);
    });
    it("the message and the note are one tap told twice, and it is acted on once, whichever comes first", async () => {
      const at = Date.now(), url = `/?open=hub&what=request&id=${ID}`;
      const box = tapBox({ url, at });
      const open = vi.fn();
      renderHook(() => usePhonePings("jwt", open));
      await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
      say({ type: "jarvis:open", url, at });
      expect(open).toHaveBeenCalledTimes(1);
      // The other order.
      box.leave({ url, at: at + 5 });
      say({ type: "jarvis:open", url, at: at + 5 });
      front("visible");
      await waitFor(() => expect(box.holds()).toBeUndefined());
      await new Promise((r) => setTimeout(r, 0));
      expect(open).toHaveBeenCalledTimes(2);
    });
    it("closed, and the phone opened the start page whatever address it was handed: the note says where and what", async () => {
      tapBox({ url: `/?open=hub&what=trouble&id=${ID}`, at: Date.now() - 2000 });
      const open = vi.fn();
      renderHook(() => usePhonePings("jwt", open));
      await waitFor(() => expect(open).toHaveBeenCalledWith("hub", { kind: "trouble", id: ID }));
    });
    it("closed, with the address saying it already: the note of the same tap is thrown away, not acted on again", async () => {
      window.history.replaceState(null, "", `/?open=room&what=message&id=${ID}`);
      const box = tapBox({ url: `/?open=room&what=message&id=${ID}`, at: Date.now() });
      const open = vi.fn();
      renderHook(() => usePhonePings("jwt", open));
      await waitFor(() => expect(box.deleted).toHaveBeenCalled());
      front("visible");
      await new Promise((r) => setTimeout(r, 0));
      expect(open).toHaveBeenCalledTimes(1);
    });
  });
});

describe("the worker's note of a tap", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("is read once and deleted", async () => {
    const box = tapBox({ url: "/?open=room", at: 1000 });
    expect(await takeTap(1500)).toEqual({ url: "/?open=room", at: 1000 });
    expect(box.deleted).toHaveBeenCalledTimes(1);
    expect(await takeTap(1500)).toBeNull();
  });
  it("an old one, one from the future and one that is not a note are deleted unread", async () => {
    for (const note of [{ url: "/?open=room", at: 0 }, { url: "/?open=room", at: TAP_FRESH_MS * 3 }, { url: 7, at: 1000 }, "words", null]) {
      const box = tapBox(note);
      expect(await takeTap(TAP_FRESH_MS + 1)).toBeNull();
      expect(box.holds()).toBeUndefined();
    }
  });
  it("a phone with nowhere to keep one, or one that refuses, is no note and no error", async () => {
    vi.stubGlobal("caches", undefined);
    expect(await takeTap()).toBeNull();
    vi.stubGlobal("caches", { open: async () => { throw new Error("no"); } });
    expect(await takeTap()).toBeNull();
  });
});
