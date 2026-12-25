// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const catchUpMail = vi.fn(async (_c: unknown, _d: { carryOn: () => boolean }) => 1);
vi.mock("../email/catchUp", () => ({ catchUpMail: (c: unknown, d: { carryOn: () => boolean }) => catchUpMail(c, d) }));
import { SETTLE_MS, useMailCatchUp } from "./useMailCatchUp";

const base = { client: {} as never, token: "t", on: true, inEmail: false, onRead: vi.fn() };
describe("the app asks for mail when it opens", () => {
  beforeEach(() => { vi.useFakeTimers(); catchUpMail.mockClear(); base.onRead.mockClear(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("waits for the page to settle, asks once, and never again while the app just stands open", async () => {
    renderHook(() => useMailCatchUp(base));
    await vi.advanceTimersByTimeAsync(SETTLE_MS - 1);
    expect(catchUpMail).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(catchUpMail).toHaveBeenCalledTimes(1);
    expect(base.onRead).toHaveBeenCalledTimes(1);
  });

  it("asks again when the app comes back to the front", async () => {
    renderHook(() => useMailCatchUp(base));
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(catchUpMail).toHaveBeenCalledTimes(2);
  });

  it("asks nothing signed out, with Email off, or while the Email page reads for itself, and a renewed sign-in does not start it over", async () => {
    for (const over of [{ token: null }, { on: false }, { inEmail: true }, { client: null }]) { renderHook(() => useMailCatchUp({ ...base, ...over })); await vi.advanceTimersByTimeAsync(SETTLE_MS * 2); cleanup(); }
    expect(catchUpMail).not.toHaveBeenCalled();
    const h = renderHook((p: { token: string }) => useMailCatchUp({ ...base, ...p }), { initialProps: { token: "one" } });
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    h.rerender({ token: "two" });
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 2);
    expect(catchUpMail).toHaveBeenCalledTimes(1);
  });

  it("opening the Email page stops a read under way before its next call", async () => {
    let carry: () => boolean = () => false;
    catchUpMail.mockImplementationOnce(async (_c, d) => { carry = d.carryOn; return new Promise<number>(() => {}); });
    const h = renderHook((p: { inEmail: boolean }) => useMailCatchUp({ ...base, ...p }), { initialProps: { inEmail: false } });
    await vi.advanceTimersByTimeAsync(SETTLE_MS);
    expect(carry()).toBe(true);
    h.rerender({ inEmail: true });
    expect(carry()).toBe(false);
  });

  it("the shell asks for it on every page, and it can only read", () => {
    const shell = readFileSync(join(__dirname, "AppShell.tsx"), "utf8");
    expect(shell).toMatch(/useMailCatchUp\(\{[^\n]*inEmail: active === "messages"/);
    const src = readFileSync(join(__dirname, "../email/catchUp.ts"), "utf8");
    expect(src).toMatch(/import \{ listAccounts, syncAccount, type EmailAccount, type Fetch \} from "\.\/emailClient"/);
    expect(src).not.toMatch(/\bfetch\(|apiPost|\.rpc\(/);
  });
});
