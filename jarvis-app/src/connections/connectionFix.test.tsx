// @vitest-environment jsdom
// Dave, 26 December 2026, with a picture of his Needs You page ("Mail Not Updating" beside a warning mark and nothing to tap): "We should
// have action buttons for problems when we can do it. Like when you say my email's not loading, can I click a button and connect it or
// something. Just don't give me problems without solutions all day."
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

const h = vi.hoisted(() => ({ reconnect: vi.fn(async (_e: string) => ({})), warm: vi.fn(), read: vi.fn(async (_t: unknown, _e: string) => true), google: true }));
vi.mock("./google/GoogleSession", () => ({ useOptionalGoogle: () => (h.google ? { reconnect: h.reconnect, warmReconnect: h.warm } : null) }));
vi.mock("../email/catchUp", () => ({ readMailNow: (t: unknown, e: string) => h.read(t, e) }));

import { FIX_LABEL, UI_STATES, fixFor, viewOf, type AccountStatus } from "./connectionStatus";
import { MAIL_UPDATED, NOT_RECONNECTED, STILL_NOT_UPDATING, useConnectionFix, useWarmReconnect } from "./useConnectionFix";
import { ReconnectCancelled } from "./google/reconnect";
import { HAND_OFF, setHandOffDoor } from "../shared/handOff";
import { hideToast, subscribeToast, type ToastState } from "../shared/toast";
import { statusHeadline } from "../email/statusHeadline";
import type { EmailAccount } from "../email/emailClient";

const A = "dave@example.test";
let toast: ToastState | null = null;
let stop = () => {};
beforeEach(() => { h.reconnect.mockReset().mockResolvedValue({}); h.warm.mockReset(); h.read.mockReset().mockResolvedValue(true); h.google = true; toast = null; stop = subscribeToast((t) => { toast = t; }); });
// An error stays until it is resolved, and one held behind another comes back when that one goes: every one is closed.
afterEach(() => { for (let i = 0; i < 8; i++) hideToast(); stop(); setHandOffDoor(null); cleanup(); });

const now = new Date();
const status = (o: Partial<AccountStatus>): AccountStatus => ({
  email: A, state: "connected", auth_state: "valid", transient: null, lastError: null, lastErrorAt: null, checkedAt: now.toISOString(),
  lastSuccessfulSyncAt: now.toISOString(), delivery: { kind: "poll", liveness: "fresh" }, incident: null, ...o,
} as unknown as AccountStatus);

describe("every state that is a problem has a fix", () => {
  const views = [
    viewOf(status({}), now, false),
    viewOf(status({ checkedAt: new Date(now.getTime() - 86_400_000).toISOString() }), now, true),
    viewOf(status({ state: "pending_auth" }), now, true),
    viewOf(status({ state: "error", lastError: "identity_mismatch" }), now, true),
    viewOf(status({ state: "error" }), now, true),
    viewOf(status({ state: "warning", transient: "temporarily_limited" }), now, true),
    viewOf(status({ state: "warning", transient: "service_unavailable" }), now, true),
    viewOf(status({ delivery: { kind: "poll", liveness: "stale" } }), now, true),
    viewOf(status({ delivery: { kind: "poll", liveness: "never" }, lastSuccessfulSyncAt: null }), now, true),
  ];
  it("the views above are every state there is but connected", () => {
    expect([...new Set(views.map((v) => v.state))].sort()).toEqual(["offline", "stale", ...UI_STATES.filter((s) => s !== "connected")].sort());
  });
  it("none of them is drawn with nothing to tap", () => {
    for (const v of views) { const fix = fixFor(v); expect(fix, v.headline).not.toBeNull(); expect(FIX_LABEL[fix!]).toMatch(/\S/); }
    expect(fixFor(viewOf(status({}), now, true))).toBeNull();
  });
  it("Mail Not Updating carries Reconnect, his own example", () => {
    const v = viewOf(status({ delivery: { kind: "poll", liveness: "stale" } }), now, true);
    expect(v.headline).toBe("Mail Not Updating");
    expect(FIX_LABEL[fixFor(v)!]).toBe("Reconnect");
  });
  it("a limit or an outage is tried now, and a phone that was offline is checked again", () => {
    expect(fixFor(viewOf(status({ state: "warning", transient: "temporarily_limited" }), now, true))).toBe("read_now");
    expect(fixFor(viewOf(status({}), now, false))).toBe("check_again");
  });
  it("the Email page's one headline never states a problem without its button", () => {
    const account = { id: "a1", address: A, state: "connected", sync_state: "current" } as unknown as EmailAccount;
    for (const v of views) {
      const head = statusHeadline({ accounts: [account], views: new Map([[A, v]]), sent: [], scope: null });
      if (head.facts.length > 0) expect(head.action, v.headline).not.toBeNull();
    }
    for (const sync_state of ["failed", "stale", "paused"]) {
      const head = statusHeadline({ accounts: [{ ...account, sync_state } as EmailAccount], views: new Map(), sent: [], scope: null });
      expect(head.facts.length).toBeGreaterThan(0);
      expect(head.action, sync_state).not.toBeNull();
    }
  });
});

describe("the tap mends it right there", () => {
  const hook = (refresh = vi.fn(async () => {}), fallback = vi.fn()) => ({ refresh, fallback, ...renderHook(() => useConnectionFix({ token: "t", refresh, fallback, where: "Needs You" })) });
  it("Reconnect starts the Gmail reconnect for that address, reads the mailbox now, asks the status again and says so", async () => {
    const { result, refresh, fallback } = hook();
    await act(() => result.current.run(A, "reconnect"));
    expect(h.reconnect).toHaveBeenCalledWith(A);
    expect(h.read).toHaveBeenCalledWith("t", A);
    expect(h.reconnect.mock.invocationCallOrder[0]!).toBeLessThan(h.read.mock.invocationCallOrder[0]!);
    expect(refresh).toHaveBeenCalledWith(true);
    expect(fallback).not.toHaveBeenCalled();
    expect(toast).toMatchObject({ message: `${MAIL_UPDATED} · ${A}` });
    expect(toast!.error).toBeFalsy();
  });
  it("a reconnect that fails says so and carries Hand It to the Team, with the problem attached", async () => {
    const posted: string[] = [];
    setHandOffDoor(async (body) => { posted.push(body); return true; }, "abc1234");
    h.reconnect.mockRejectedValueOnce(new Error("Google refused"));
    const { result } = hook();
    await act(() => result.current.run(A, "reconnect"));
    expect(h.read).not.toHaveBeenCalled();
    expect(toast).toMatchObject({ error: true, message: `${NOT_RECONNECTED} · ${A}`, actionLabel: HAND_OFF });
    await act(async () => { toast!.onAction!(); await Promise.resolve(); });
    expect(posted).toHaveLength(1);
    expect(posted[0]).toContain(`Problem: ${NOT_RECONNECTED} · ${A}`);
    expect(posted[0]).toContain("Shown on: Needs You");
    expect(posted[0]).toContain("Build: abc1234");
  });
  it("mail that still does not update after the tap is not left as a dead end", async () => {
    setHandOffDoor(async () => true);
    h.read.mockResolvedValueOnce(false);
    const { result } = hook();
    await act(() => result.current.run(A, "read_now"));
    expect(h.reconnect).not.toHaveBeenCalled();
    expect(toast).toMatchObject({ error: true, message: `${STILL_NOT_UPDATING} · ${A}`, actionLabel: HAND_OFF });
  });
  it("with no team to hand it to, the failure carries Try Again", async () => {
    h.read.mockResolvedValueOnce(false);
    const { result } = hook();
    await act(() => result.current.run(A, "read_now"));
    expect(toast).toMatchObject({ error: true, actionLabel: "Try Again" });
    await act(async () => { toast!.onAction!(); await Promise.resolve(); await Promise.resolve(); });
    expect(h.read).toHaveBeenCalledTimes(2);
  });
  it("closing Google's window is his choice: nothing is said and nothing is read", async () => {
    h.reconnect.mockRejectedValueOnce(new ReconnectCancelled());
    const { result } = hook();
    await act(() => result.current.run(A, "reconnect"));
    expect(toast).toBeNull();
    expect(h.read).not.toHaveBeenCalled();
  });
  it("Check Again asks the status again and touches no mailbox", async () => {
    const { result, refresh } = hook();
    await act(() => result.current.run(null, "check_again"));
    expect(refresh).toHaveBeenCalledWith(true);
    expect(h.reconnect).not.toHaveBeenCalled();
    expect(h.read).not.toHaveBeenCalled();
  });
  it("a build with no Google session goes where reconnecting is done", async () => {
    h.google = false;
    const { result, fallback } = hook();
    await act(() => result.current.run(A, "reconnect"));
    expect(fallback).toHaveBeenCalledTimes(1);
  });
  it("the tap is made ready while the line is on the screen, once per address", () => {
    const { rerender } = renderHook(({ list }: { list: string[] }) => useWarmReconnect({ reconnect: h.reconnect, warmReconnect: h.warm } as never, list), { initialProps: { list: [A] } });
    rerender({ list: [A] });
    expect(h.warm).toHaveBeenCalledTimes(1);
    expect(h.warm).toHaveBeenCalledWith(A);
  });
  // The session hands out a new warmReconnect each time a token is stored, and getting ready stores a token. A line on the screen
  // is never a reason to ask the sign-in server twice.
  it("a new warmReconnect from the session is not a reason to ask again", () => {
    const asks: string[] = [];
    const session = () => ({ reconnect: h.reconnect, warmReconnect: (e: string) => { asks.push(e); } }) as never;
    const { rerender } = renderHook(({ g }: { g: never }) => useWarmReconnect(g, [A]), { initialProps: { g: session() } });
    for (let i = 0; i < 20; i++) rerender({ g: session() });
    expect(asks).toEqual([A]);
  });
  it("a second address on the screen is made ready too, and the first is not asked twice", () => {
    const { rerender } = renderHook(({ list }: { list: string[] }) => useWarmReconnect({ reconnect: h.reconnect, warmReconnect: h.warm } as never, list), { initialProps: { list: [A] } });
    rerender({ list: [A, "second@example.test"] });
    expect(h.warm.mock.calls.map((c) => c[0])).toEqual([A, "second@example.test"]);
  });
});
