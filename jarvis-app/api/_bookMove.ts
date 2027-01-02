import { DEFAULT_GUEST_POLICY, readPolicy, refusal, type GuestPolicy, type Refusal } from "../src/booking/guestPolicy";

// A GUEST MOVES THEIR OWN BOOKING (fine:81, 29 December 2026). The half of api/book.ts that knows the owner's policy and how a booking
// changes hands with itself. It lives beside the route, not in it, because the function budget allows no new route and because this is
// the part worth testing by itself.
//
// ONE STATEMENT MOVES IT. The booking keeps its id and its range is replaced, so the old hour is free and the new one taken in the same
// instant, under the exclusion constraint that has always refused a double booking. There is never a second booking and never none.
//
// TWO ROADS, ONE RULE.
//   With track3 0008 run: the database's own function decides (booking_guest_move), under a row lock, with the owner's policy and a count.
//   Without it: the same single UPDATE of the same row, and the default policy, which is what cancel has always been: any time before it
//   starts, no count. Nothing is promised that the database cannot keep: the owner's two controls are not drawn until 0008 is there.
//
// IT FAILS CLOSED. Only the database saying "no such column" or "no such function" means 0008 is absent. Any other failure is a failure:
// a policy that could not be read is never taken to be the default.

export interface Ctx { url: string; key: string }
type Fetch = typeof fetch;

const hdrs = (c: Ctx, extra: Record<string, string> = {}): Record<string, string> =>
  ({ apikey: c.key, Authorization: `Bearer ${c.key}`, "content-type": "application/json", ...extra });

/** The database's own word for what went wrong, when it gave one. */
async function pgCode(r: Response): Promise<string> {
  try { return String(((await r.clone().json()) as { code?: unknown }).code ?? ""); } catch { return ""; }
}
/** 42703 is Postgres's "no such column"; PGRST204 and PGRST202 are the gateway's own for a column and a function it does not know. */
const ABSENT = new Set(["42703", "PGRST204", "PGRST202", "42883"]);

export interface Standing { policy: GuestPolicy; moves: number; stored: boolean }

/** The owner's policy for one booking and how often it has moved. `stored: false` is a database without 0008: the default, and no count. */
export async function standingOf(c: Ctx, bookingId: string, f: Fetch = fetch): Promise<Standing> {
  const r = await f(`${c.url}/rest/v1/bookings?id=eq.${encodeURIComponent(bookingId)}&select=guest_moves,bookable_types(guest_change_notice_hours,guest_max_moves)&limit=1`, { headers: hdrs(c) });
  if (!r.ok) {
    if (ABSENT.has(await pgCode(r))) return { policy: DEFAULT_GUEST_POLICY, moves: 0, stored: false };
    throw new Error(`policy: ${r.status}`);
  }
  const row = ((await r.json()) as { guest_moves?: number; bookable_types?: { guest_change_notice_hours?: number; guest_max_moves?: number | null } | null }[])[0];
  if (!row) return { policy: DEFAULT_GUEST_POLICY, moves: 0, stored: true };
  return { policy: readPolicy(row.bookable_types?.guest_change_notice_hours, row.bookable_types?.guest_max_moves), moves: Number(row.guest_moves) || 0, stored: true };
}

export type MoveCode = Refusal | "TAKEN" | "NOT_FOUND" | "INVALID";
export type Moved =
  | { ok: true; same: boolean; moves: number }
  | { ok: false; code: MoveCode };

const CODES: readonly string[] = ["NOT_STANDING", "STARTED", "TOO_LATE", "NO_MOVES_LEFT", "TAKEN", "NOT_FOUND", "INVALID"];

export interface MoveJob {
  bookingId: string;
  status: string;
  /** Where it stands now. */
  wasStartMs: number | null;
  startMs: number;
  endMs: number;
  nowMs: number;
}

/** Move it. The new start has already been checked against the owner's own grid by the caller; this is the policy and the race. */
export async function moveBooking(c: Ctx, job: MoveJob, standing: Standing, f: Fetch = fetch): Promise<Moved> {
  const start = new Date(job.startMs).toISOString(), end = new Date(job.endMs).toISOString();
  if (standing.stored) {
    const r = await f(`${c.url}/rest/v1/rpc/booking_guest_move`, { method: "POST", headers: hdrs(c), body: JSON.stringify({ p_booking: job.bookingId, p_start: start, p_end: end }) });
    if (r.ok) {
      const d = (await r.json()) as { error?: string; moved?: boolean; same?: boolean; moves?: number };
      if (d.error) return { ok: false, code: CODES.includes(d.error) ? (d.error as MoveCode) : "INVALID" };
      return { ok: true, same: d.same === true, moves: Number(d.moves) || 0 };
    }
    // The columns are there and the function is not: half of 0008. The plain road below still moves it rightly.
    if (!ABSENT.has(await pgCode(r))) throw new Error(`move: ${r.status}`);
  }
  const why = refusal(standing.policy, { status: job.status, startMs: job.wasStartMs, moves: standing.moves }, job.nowMs, true);
  if (why) return { ok: false, code: why };
  if (job.wasStartMs === job.startMs) return { ok: true, same: true, moves: standing.moves };
  const r = await f(`${c.url}/rest/v1/bookings?id=eq.${encodeURIComponent(job.bookingId)}&status=eq.confirmed`, {
    method: "PATCH", headers: hdrs(c, { Prefer: "return=representation" }), body: JSON.stringify({ time_range: `["${start}","${end}")` }),
  });
  // The exclusion constraint's refusal (23P01). The gateway answers it 409 on some versions and 400 on others, so the code is read too.
  if (!r.ok) {
    if (r.status === 409 || (await pgCode(r)) === "23P01") return { ok: false, code: "TAKEN" };
    throw new Error(`move: ${r.status}`);
  }
  const rows = (await r.json()) as unknown[];
  // No row changed: it was cancelled between the look and the move.
  if (!Array.isArray(rows) || rows.length === 0) return { ok: false, code: "NOT_STANDING" };
  return { ok: true, same: false, moves: standing.moves + 1 };
}

export type Cancelled = { ok: true; already: boolean } | { ok: false; code: Refusal | "NOT_FOUND" };

/** Cancel it, under the same policy. With no notice set this is exactly what the route has always done. */
export async function cancelBooking(c: Ctx, job: { bookingId: string; status: string; startMs: number | null; nowMs: number }, standing: Standing, f: Fetch = fetch): Promise<Cancelled> {
  if (job.status !== "confirmed") return { ok: true, already: true };
  if (standing.stored) {
    const r = await f(`${c.url}/rest/v1/rpc/booking_guest_cancel`, { method: "POST", headers: hdrs(c), body: JSON.stringify({ p_booking: job.bookingId }) });
    if (r.ok) {
      const d = (await r.json()) as { error?: string; already?: boolean };
      if (d.error) return { ok: false, code: d.error === "NOT_FOUND" ? "NOT_FOUND" : d.error === "TOO_LATE" ? "TOO_LATE" : "NOT_STANDING" };
      return { ok: true, already: d.already === true };
    }
    if (!ABSENT.has(await pgCode(r))) throw new Error(`cancel: ${r.status}`);
  }
  const why = refusal(standing.policy, { status: job.status, startMs: job.startMs, moves: standing.moves }, job.nowMs, false);
  if (why) return { ok: false, code: why };
  const r = await f(`${c.url}/rest/v1/bookings?id=eq.${encodeURIComponent(job.bookingId)}&status=eq.confirmed`, {
    method: "PATCH", headers: hdrs(c, { Prefer: "return=representation" }), body: JSON.stringify({ status: "cancelled" }),
  });
  if (!r.ok) throw new Error(`cancel: ${r.status}`);
  return { ok: true, already: false };
}

/** The owner's policy, written to the service's row. False when the database has nowhere to keep it (no 0008): the caller says so. */
export async function savePolicy(c: Ctx, typeId: string, p: GuestPolicy, f: Fetch = fetch): Promise<boolean> {
  const r = await f(`${c.url}/rest/v1/bookable_types?id=eq.${encodeURIComponent(typeId)}`, {
    method: "PATCH", headers: hdrs(c), body: JSON.stringify({ guest_change_notice_hours: p.noticeHours, guest_max_moves: p.maxMoves }),
  });
  if (r.ok) return true;
  if (ABSENT.has(await pgCode(r))) return false;
  throw new Error(`policy save: ${r.status}`);
}

/** The owner's policy as the service's row holds it, or null when the database has nowhere to keep one. */
export async function readStoredPolicy(c: Ctx, typeId: string, f: Fetch = fetch): Promise<GuestPolicy | null> {
  const r = await f(`${c.url}/rest/v1/bookable_types?id=eq.${encodeURIComponent(typeId)}&select=guest_change_notice_hours,guest_max_moves&limit=1`, { headers: hdrs(c) });
  if (!r.ok) {
    if (ABSENT.has(await pgCode(r))) return null;
    throw new Error(`policy read: ${r.status}`);
  }
  const row = ((await r.json()) as { guest_change_notice_hours?: number; guest_max_moves?: number | null }[])[0];
  return row ? readPolicy(row.guest_change_notice_hours, row.guest_max_moves) : { ...DEFAULT_GUEST_POLICY };
}
