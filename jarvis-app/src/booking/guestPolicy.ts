// WHAT A GUEST MAY DO WITH THEIR OWN BOOKING (fine:81, 29 December 2026).
//
// His pick, as the catalog holds it: "Booking cancellation": `Show policy then confirm and send receipt`, with his note "Reschedule and
// choice 1", ruled 17 December (A2): build the pick as written and add a Reschedule option on that screen. ("choice 1" is unexplained in
// the catalog and is not built.)
//
// The policy is the OWNER'S, set on Schedule's Booking page and kept on the service's own row in the booking database: how late a guest
// may move or cancel, and how many times one booking may be moved. The defaults are what cancel has always done: any time, no limit.
//
// One module for three readers, so they cannot disagree: the public route decides with it, the guest's page says it before they try
// (its sentences are the page's own, in booking/PublicCancelPage.tsx, where prose to a guest lives), and the owner's page says what it
// will mean. The database's own rule (booking_guest_refusal, track3 0008) is this one, line for line.
// Pure: no clock but the one handed in.

export interface GuestPolicy {
  /** Hours before the start after which a guest can no longer move or cancel. 0: until it starts. */
  noticeHours: number;
  /** How many times a guest may move one booking. null: no limit. 0: never. */
  maxMoves: number | null;
}

export const DEFAULT_GUEST_POLICY: GuestPolicy = { noticeHours: 0, maxMoves: null };

/** What the owner can pick. A notice the page does not offer still reads (an older build, another device) and is kept as it is. */
export const NOTICE_CHOICES = [0, 2, 12, 24, 48, 72] as const;
export const MOVE_CHOICES = [null, 2, 1, 0] as const;

export type Refusal = "NOT_STANDING" | "STARTED" | "TOO_LATE" | "NO_MOVES_LEFT";

const HOUR = 3_600_000;

/** A policy as it arrives from a row or a phone: anything that is not a policy is the default, never a guess. */
export function readPolicy(notice: unknown, max: unknown): GuestPolicy {
  const n = typeof notice === "number" && Number.isFinite(notice) ? Math.min(720, Math.max(0, Math.round(notice))) : 0;
  const m = typeof max === "number" && Number.isFinite(max) ? Math.min(20, Math.max(0, Math.round(max))) : null;
  return { noticeHours: n, maxMoves: m };
}

/** What stops a guest, in the order a person would say it; null when nothing does. `moving` false asks about a cancel. */
export function refusal(p: GuestPolicy, b: { status: string; startMs: number | null; moves: number }, nowMs: number, moving: boolean): Refusal | null {
  if (b.status !== "confirmed") return "NOT_STANDING";
  if (b.startMs === null) return moving ? "STARTED" : null;
  if (moving && b.startMs <= nowMs) return "STARTED";
  if (p.noticeHours > 0 && b.startMs - p.noticeHours * HOUR < nowMs) return "TOO_LATE";
  if (moving && p.maxMoves !== null && b.moves >= p.maxMoves) return "NO_MOVES_LEFT";
  return null;
}

/** What the server tells the guest's page about one booking. */
export interface PolicyFace {
  noticeHours: number;
  maxMoves: number | null;
  moves: number;
  canMove: boolean;
  canCancel: boolean;
  /** Why not, when either is false. */
  moveWhy?: Refusal;
  cancelWhy?: Refusal;
}

export function faceOf(p: GuestPolicy, b: { status: string; startMs: number | null; moves: number }, nowMs: number): PolicyFace {
  const moveWhy = refusal(p, b, nowMs, true), cancelWhy = refusal(p, b, nowMs, false);
  return {
    noticeHours: p.noticeHours, maxMoves: p.maxMoves, moves: b.moves, canMove: moveWhy === null, canCancel: cancelWhy === null,
    ...(moveWhy ? { moveWhy } : {}), ...(cancelWhy ? { cancelWhy } : {}),
  };
}

/** The words on the owner's two menus. */
const span = (h: number): string => (h % 24 === 0 && h >= 48 ? `${h / 24} Days` : `${h} ${h === 1 ? "Hour" : "Hours"}`);
export const noticeLabel = (h: number): string => (h === 0 ? "Any Time" : `${span(h)} Before`);
export const movesLabel = (m: number | null): string => (m === null ? "As Often as They Like" : m === 0 ? "Never" : m === 1 ? "Once" : m === 2 ? "Twice" : `${m} Times`);

/** The same policy as the owner reads it under the two controls, before it is published. */
export function ownerSentence(p: GuestPolicy): string {
  const when = p.noticeHours > 0 ? `until ${span(p.noticeHours)} before a meeting` : "any time before a meeting starts";
  const moves = p.maxMoves === null ? "can move it as often as they like" : p.maxMoves === 0 ? "cannot move it, only cancel" : p.maxMoves === 1 ? "can move it once" : `can move it ${p.maxMoves} times`;
  return `A guest can cancel ${when}, and ${moves}`;
}
