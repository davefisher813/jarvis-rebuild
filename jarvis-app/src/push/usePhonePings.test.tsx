// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";

const resub = vi.fn(async () => "kept" as const);
vi.mock("../shared/webPush", () => ({ resubscribeIfNeeded: (...a: unknown[]) => resub(...(a as [])) }));
import { placeOf, usePhonePings } from "./usePhonePings";

describe("where an alert points", () => {
  it("is the Room or the Hub and nothing else", () => {
    expect(placeOf("/?open=room")).toBe("room");
    expect(placeOf("https://app.example/?open=hub&x=1")).toBe("hub");
    expect(placeOf("/?open=settings")).toBeNull();
    expect(placeOf("/")).toBeNull();
    expect(placeOf("javascript:alert(1)")).toBeNull();
  });
});

describe("the phone's half of a ping", () => {
  let listeners: ((e: MessageEvent) => void)[];
  beforeEach(() => {
    resub.mockClear();
    listeners = [];
    vi.stubGlobal("navigator", { serviceWorker: { addEventListener: (_: string, fn: (e: MessageEvent) => void) => { listeners.push(fn); }, removeEventListener: (_: string, fn: (e: MessageEvent) => void) => { listeners = listeners.filter((l) => l !== fn); } } });
    window.history.replaceState(null, "", "/");
  });
  afterEach(() => { vi.unstubAllGlobals(); });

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
    expect(open).toHaveBeenCalledWith("room");
    expect(window.location.search).toBe("?keep=1");
  });
  it("already open, a tapped alert goes where it pointed; any other message is ignored", () => {
    const open = vi.fn();
    const { unmount } = renderHook(() => usePhonePings("jwt", open));
    listeners.forEach((l) => l({ data: { type: "jarvis:open", url: "/?open=hub" } } as MessageEvent));
    listeners.forEach((l) => l({ data: { type: "jarvis:open", url: "/" } } as MessageEvent));
    listeners.forEach((l) => l({ data: { type: "other", url: "/?open=room" } } as MessageEvent));
    listeners.forEach((l) => l({ data: null } as MessageEvent));
    expect(open.mock.calls).toEqual([["hub"]]);
    unmount();
    expect(listeners).toHaveLength(0);
  });
});
