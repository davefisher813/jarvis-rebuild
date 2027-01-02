import { describe, it, expect, vi } from "vitest";
import { cancelBooking, moveBooking, readStoredPolicy, savePolicy, standingOf } from "./_bookMove";
import { DEFAULT_GUEST_POLICY } from "../src/booking/guestPolicy";

// A GUEST MOVES THEIR OWN BOOKING, the server's half (fine:81). Two roads and one rule: the database's own function where track3 0008 has
// been run, and the same single change of the same row where it has not. What the database itself does is proven against a real Postgres
// in jarvis-core/supabase/tests/guestmove.sh; this holds which road is taken, and that nothing but "not there" is ever read as not there.

const C = { url: "https://t3.example.test", key: "service" };
const HOUR = 3_600_000;
const NOW = Date.now();
const START = NOW + 48 * HOUR, NEW = NOW + 72 * HOUR;

type Call = { url: string; method: string; body: unknown };
const res = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
function server(answer: (c: Call) => Response) {
  const calls: Call[] = [];
  const f = vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const c = { url: String(u), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null };
    calls.push(c);
    return answer(c);
  }) as unknown as typeof fetch;
  return { f, calls };
}
const job = { bookingId: "b-1", status: "confirmed", wasStartMs: START, startMs: NEW, endMs: NEW + HOUR / 2, nowMs: NOW };
const NO_COLUMN = res(400, { code: "42703", message: "column bookings.guest_moves does not exist" });
const NO_FUNCTION = res(404, { code: "PGRST202", message: "Could not find the function" });

describe("the owner's policy for a booking", () => {
  it("is read from the service's own row, with how often the booking has moved", async () => {
    const { f } = server(() => res(200, [{ guest_moves: 1, bookable_types: { guest_change_notice_hours: 24, guest_max_moves: 2 } }]));
    expect(await standingOf(C, "b-1", f)).toEqual({ policy: { noticeHours: 24, maxMoves: 2 }, moves: 1, stored: true });
  });
  it("is the default, and said to be unstored, on a database with nowhere to keep one", async () => {
    const { f } = server(() => NO_COLUMN);
    expect(await standingOf(C, "b-1", f)).toEqual({ policy: DEFAULT_GUEST_POLICY, moves: 0, stored: false });
  });
  it("is never taken to be the default because the read failed some other way", async () => {
    const { f } = server(() => res(503, { message: "upstream" }));
    await expect(standingOf(C, "b-1", f)).rejects.toThrow();
    const { f: g } = server(() => res(401, { code: "PGRST301" }));
    await expect(standingOf(C, "b-1", g)).rejects.toThrow();
  });
});

describe("moving it", () => {
  const stored = { policy: DEFAULT_GUEST_POLICY, moves: 0, stored: true };
  const plain = { policy: DEFAULT_GUEST_POLICY, moves: 0, stored: false };

  it("asks the database's own function where it is there, with the booking and the new range and nothing else", async () => {
    const { f, calls } = server(() => res(200, { moved: true, id: "b-1", moves: 1 }));
    expect(await moveBooking(C, job, stored, f)).toEqual({ ok: true, same: false, moves: 1 });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://t3.example.test/rest/v1/rpc/booking_guest_move");
    expect(calls[0]!.body).toEqual({ p_booking: "b-1", p_start: new Date(NEW).toISOString(), p_end: new Date(NEW + HOUR / 2).toISOString() });
  });
  it("passes on the database's refusal word for word", async () => {
    for (const code of ["TAKEN", "TOO_LATE", "NO_MOVES_LEFT", "STARTED", "NOT_STANDING", "NOT_FOUND"]) {
      const { f } = server(() => res(200, { error: code }));
      expect(await moveBooking(C, job, stored, f)).toEqual({ ok: false, code });
    }
  });
  it("without the function, changes the one row in one statement: the same booking, never a second", async () => {
    const { f, calls } = server((c) => (c.method === "PATCH" ? res(200, [{ id: "b-1" }]) : NO_FUNCTION));
    expect(await moveBooking(C, job, plain, f)).toEqual({ ok: true, same: false, moves: 1 });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.method).toBe("PATCH");
    expect(calls[0]!.url).toBe("https://t3.example.test/rest/v1/bookings?id=eq.b-1&status=eq.confirmed");
    expect(calls[0]!.body).toEqual({ time_range: `["${new Date(NEW).toISOString()}","${new Date(NEW + HOUR / 2).toISOString()}")` });
    expect(calls.some((c) => c.method === "POST" || c.method === "DELETE")).toBe(false);
  });
  it("reads the exclusion constraint's refusal as taken, whichever status the gateway gives it", async () => {
    for (const r of [res(409, { code: "23P01" }), res(400, { code: "23P01" }), res(409, {})]) {
      const { f } = server(() => r.clone());
      expect(await moveBooking(C, job, plain, f)).toEqual({ ok: false, code: "TAKEN" });
    }
  });
  it("a booking cancelled between the look and the move is not moved", async () => {
    const { f } = server(() => res(200, []));
    expect(await moveBooking(C, job, plain, f)).toEqual({ ok: false, code: "NOT_STANDING" });
  });
  it("the plain road holds the same rule before it writes", async () => {
    const { f, calls } = server(() => res(200, [{ id: "b-1" }]));
    expect(await moveBooking(C, { ...job, wasStartMs: NOW - HOUR }, plain, f)).toEqual({ ok: false, code: "STARTED" });
    expect(await moveBooking(C, { ...job, status: "cancelled" }, plain, f)).toEqual({ ok: false, code: "NOT_STANDING" });
    expect(calls).toHaveLength(0);
  });
  it("a move to the hour it already has changes nothing and counts nothing", async () => {
    const { f, calls } = server(() => res(200, [{ id: "b-1" }]));
    expect(await moveBooking(C, { ...job, startMs: START }, plain, f)).toEqual({ ok: true, same: true, moves: 0 });
    expect(calls).toHaveLength(0);
  });
  it("half of 0008 (the columns and no function) still moves it rightly", async () => {
    const { f, calls } = server((c) => (c.url.includes("/rpc/") ? NO_FUNCTION : res(200, [{ id: "b-1" }])));
    expect(await moveBooking(C, job, stored, f)).toEqual({ ok: true, same: false, moves: 1 });
    expect(calls.map((c) => c.method)).toEqual(["POST", "PATCH"]);
  });
  it("any other failure is a failure, never a move", async () => {
    const { f } = server(() => res(503, {}));
    await expect(moveBooking(C, job, stored, f)).rejects.toThrow();
    await expect(moveBooking(C, job, plain, f)).rejects.toThrow();
  });
});

describe("cancelling it", () => {
  it("an already cancelled booking is a success and asks the database nothing", async () => {
    const { f, calls } = server(() => res(200, {}));
    expect(await cancelBooking(C, { bookingId: "b-1", status: "cancelled", startMs: START, nowMs: NOW }, { policy: DEFAULT_GUEST_POLICY, moves: 0, stored: true }, f)).toEqual({ ok: true, already: true });
    expect(calls).toHaveLength(0);
  });
  it("with no notice set is the one change it has always been", async () => {
    const { f, calls } = server(() => res(200, [{ id: "b-1" }]));
    expect(await cancelBooking(C, { bookingId: "b-1", status: "confirmed", startMs: START, nowMs: NOW }, { policy: DEFAULT_GUEST_POLICY, moves: 0, stored: false }, f)).toEqual({ ok: true, already: false });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toEqual({ status: "cancelled" });
  });
  it("is refused inside the owner's notice, by the database where it can say", async () => {
    const { f } = server(() => res(200, { error: "TOO_LATE" }));
    expect(await cancelBooking(C, { bookingId: "b-1", status: "confirmed", startMs: START, nowMs: NOW }, { policy: { noticeHours: 72, maxMoves: null }, moves: 0, stored: true }, f)).toEqual({ ok: false, code: "TOO_LATE" });
  });
});

describe("the owner's policy, kept", () => {
  it("is written to the service's row", async () => {
    const { f, calls } = server(() => new Response(null, { status: 204 }));
    expect(await savePolicy(C, "t-1", { noticeHours: 24, maxMoves: 1 }, f)).toBe(true);
    expect(calls[0]!.body).toEqual({ guest_change_notice_hours: 24, guest_max_moves: 1 });
  });
  it("says so when the database has nowhere to keep it, and throws on anything else", async () => {
    const { f } = server(() => res(400, { code: "PGRST204" }));
    expect(await savePolicy(C, "t-1", DEFAULT_GUEST_POLICY, f)).toBe(false);
    expect(await readStoredPolicy(C, "t-1", f)).toBeNull();
    const { f: g } = server(() => res(500, {}));
    await expect(savePolicy(C, "t-1", DEFAULT_GUEST_POLICY, g)).rejects.toThrow();
  });
  it("is read back as it was kept", async () => {
    const { f } = server(() => res(200, [{ guest_change_notice_hours: 12, guest_max_moves: null }]));
    expect(await readStoredPolicy(C, "t-1", f)).toEqual({ noticeHours: 12, maxMoves: null });
  });
});
