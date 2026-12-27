import { beforeEach, describe, expect, it, vi } from "vitest";
import { catchUpMail, forgetCatchUps, isDue, readMailNow, FRESH_MS, MAX_IDLE } from "./catchUp";

const NOW = Date.parse("2026-12-25T03:00:00Z");
const box = (address: string, over: Record<string, unknown> = {}) => ({ id: address, address, state: "connected", last_sync_at: "2026-12-23T03:00:00Z", sync_state: "current", ...over });
const client = (rows: unknown[]) => ({ rpc: vi.fn(async () => ({ data: rows, error: null })) }) as never;
const answer = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status });
const done = { synced: 3, removed: 0, next_page: null, complete: true, resynced: false, coverage_complete: true };
const run = (rows: unknown[], doFetch: typeof fetch, carryOn: () => boolean = () => true) => catchUpMail(client(rows), { token: () => "t", carryOn, now: () => NOW, doFetch });
const asks = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => [c[0], JSON.parse((c[1] as RequestInit).body as string)]);

describe("mail catches up when the app opens", () => {
  beforeEach(() => forgetCatchUps());

  it("reads every mailbox that has not been read lately, and only reads: one route, only the address", async () => {
    const f = vi.fn(async () => answer(done));
    expect(await run([box("a@x.org"), box("b@x.org", { last_sync_at: null })], f as never)).toBe(2);
    expect(asks(f)).toEqual([["/api/email/sync", { email: "a@x.org" }], ["/api/email/sync", { email: "b@x.org" }]]);
  });

  it("leaves alone one read lately, one that needs him to sign in, one he disconnected and one that is paused", async () => {
    const f = vi.fn(async () => answer(done));
    await run([box("a", { last_sync_at: new Date(NOW - 60_000).toISOString() }), box("b", { state: "reauth" }), box("c", { state: "disconnected" }), box("d", { sync_state: "paused" })], f as never);
    expect(f).not.toHaveBeenCalled();
    expect(isDue({ state: "connected", sync_state: "catching_up", last_sync_at: new Date(NOW).toISOString() }, NOW)).toBe(true);
  });

  it("keeps asking for a mailbox still listing its window, one call at a time, and stops when nothing more comes", async () => {
    let live = 0, most = 0, n = 0;
    const f = vi.fn(async () => { live++; most = Math.max(most, live); await Promise.resolve(); live--; n++; return answer({ ...done, synced: n < 4 ? 50 : 0, coverage_complete: false }); });
    await run([box("a@x.org")], f as never);
    expect(f).toHaveBeenCalledTimes(3 + MAX_IDLE);
    expect(most).toBe(1);
  });

  it("leaves a mailbox be once Gmail has given it all it will this minute: what was read is kept and the next open carries on", async () => {
    const f = vi.fn(async () => answer({ ...done, synced: 200, coverage_complete: false, rest: true }));
    expect(await run([box("a@x.org"), box("b@x.org")], f as never)).toBe(2);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("his own tap leaves it be then too, and says the read was taken", async () => {
    const f = vi.fn(async () => answer({ ...done, synced: 200, coverage_complete: false, rest: true }));
    expect(await readMailNow("t", "a@x.org", f as never)).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("a mailbox that fails is asked once, the next one is still read, and neither is asked again at the next look", async () => {
    const f = vi.fn(async (_u: string, o: RequestInit) => (String(o.body).includes("bad") ? answer({ code: "UNAVAILABLE", safe_message: "x" }, 503) : answer(done)));
    const rows = [box("bad@x.org"), box("good@x.org")];
    expect(await run(rows, f as never)).toBe(1);
    expect(await run(rows, f as never)).toBe(0);
    expect(f).toHaveBeenCalledTimes(2);
    expect(FRESH_MS).toBeGreaterThanOrEqual(5 * 60_000);
  });

  it("stops before the next call once the app goes to the back or the Email page opens", async () => {
    let calls = 0;
    const f = vi.fn(async () => { calls++; return answer({ ...done, coverage_complete: false }); });
    await run([box("a@x.org"), box("b@x.org")], f as never, () => calls < 1);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("signed out, or with no list to read, it asks nothing", async () => {
    const f = vi.fn();
    expect(await catchUpMail(client([box("a")]), { token: () => null, carryOn: () => true, doFetch: f as never })).toBe(0);
    expect(await catchUpMail({ rpc: async () => { throw new Error("down"); } } as never, { token: () => "t", carryOn: () => true, doFetch: f as never })).toBe(0);
    expect(f).not.toHaveBeenCalled();
  });
});
