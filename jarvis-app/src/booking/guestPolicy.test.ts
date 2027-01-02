// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { DEFAULT_GUEST_POLICY, faceOf, movesLabel, noticeLabel, ownerSentence, readPolicy, refusal } from "./guestPolicy";
import { guestSentence, refusalSentence } from "./PublicCancelPage";

// WHAT A GUEST MAY DO WITH THEIR OWN BOOKING (fine:81). One rule read by the route, the guest's page and the owner's page, so the three
// cannot disagree. The database's own copy of it is proven in jarvis-core/supabase/tests/guestmove.sh, case for case.

const HOUR = 3_600_000;
const NOW = Date.now();
const standing = (inHours: number, moves = 0) => ({ status: "confirmed", startMs: NOW + inHours * HOUR, moves });

describe("the rule", () => {
  it("by default is what cancel has always been: any time before it starts, as often as they like", () => {
    expect(refusal(DEFAULT_GUEST_POLICY, standing(0.1, 9), NOW, true)).toBeNull();
    expect(refusal(DEFAULT_GUEST_POLICY, standing(0.1), NOW, false)).toBeNull();
  });
  it("never moves a meeting that has started, though it can still be called off", () => {
    expect(refusal(DEFAULT_GUEST_POLICY, standing(-1), NOW, true)).toBe("STARTED");
    expect(refusal(DEFAULT_GUEST_POLICY, standing(-1), NOW, false)).toBeNull();
  });
  it("holds the owner's notice for a move and for a cancel alike", () => {
    const p = { noticeHours: 24, maxMoves: null };
    expect(refusal(p, standing(23), NOW, true)).toBe("TOO_LATE");
    expect(refusal(p, standing(23), NOW, false)).toBe("TOO_LATE");
    expect(refusal(p, standing(25), NOW, true)).toBeNull();
  });
  it("counts moves, and a count of none is never", () => {
    expect(refusal({ noticeHours: 0, maxMoves: 1 }, standing(48, 0), NOW, true)).toBeNull();
    expect(refusal({ noticeHours: 0, maxMoves: 1 }, standing(48, 1), NOW, true)).toBe("NO_MOVES_LEFT");
    expect(refusal({ noticeHours: 0, maxMoves: 0 }, standing(48, 0), NOW, true)).toBe("NO_MOVES_LEFT");
    // The count is of moves. A cancel is not one.
    expect(refusal({ noticeHours: 0, maxMoves: 0 }, standing(48, 0), NOW, false)).toBeNull();
  });
  it("does nothing to a booking that is no longer standing", () => {
    expect(refusal(DEFAULT_GUEST_POLICY, { status: "cancelled", startMs: NOW + HOUR, moves: 0 }, NOW, true)).toBe("NOT_STANDING");
  });
});

describe("a policy read from a row or a phone", () => {
  it("is the default for anything that is not one, never a guess", () => {
    expect(readPolicy(undefined, undefined)).toEqual(DEFAULT_GUEST_POLICY);
    expect(readPolicy("24", "2")).toEqual(DEFAULT_GUEST_POLICY);
    expect(readPolicy(NaN, null)).toEqual(DEFAULT_GUEST_POLICY);
  });
  it("is held inside what the database will take", () => {
    expect(readPolicy(9999, 99)).toEqual({ noticeHours: 720, maxMoves: 20 });
    expect(readPolicy(-3, -1)).toEqual({ noticeHours: 0, maxMoves: 0 });
    expect(readPolicy(24, 0)).toEqual({ noticeHours: 24, maxMoves: 0 });
  });
});

describe("what the guest is told before they try", () => {
  const said = (p: { noticeHours: number; maxMoves: number | null }, b: ReturnType<typeof standing>) => guestSentence(faceOf(p, b, NOW));
  it("says both doors and until when", () => {
    expect(said(DEFAULT_GUEST_POLICY, standing(48))).toBe("You can move this to another time or cancel it, any time before it starts.");
    expect(said({ noticeHours: 24, maxMoves: null }, standing(48))).toBe("You can move this to another time or cancel it, until 24 hours before it starts.");
    expect(said({ noticeHours: 48, maxMoves: null }, standing(72))).toContain("until 2 days before it starts");
  });
  it("says how many moves are left", () => {
    expect(said({ noticeHours: 0, maxMoves: 1 }, standing(48))).toContain("once more");
    expect(said({ noticeHours: 0, maxMoves: 3 }, standing(48, 1))).toContain("2 more times");
  });
  it("carries the way forward when a door is shut, every time", () => {
    const late = said({ noticeHours: 24, maxMoves: null }, standing(2));
    expect(late).toContain("too late to move or cancel here");
    expect(late).toContain("reply to your confirmation email");
    const spent = said({ noticeHours: 0, maxMoves: 1 }, standing(48, 1));
    expect(spent).toContain("you can still cancel it");
    expect(spent).toContain("reply to your confirmation email");
    expect(said({ noticeHours: 0, maxMoves: 0 }, standing(48))).toContain("Moving is switched off");
  });
  it("is one sentence with no dash in it", () => {
    for (const p of [DEFAULT_GUEST_POLICY, { noticeHours: 24, maxMoves: 1 }, { noticeHours: 2, maxMoves: 0 }]) {
      for (const b of [standing(48), standing(1), standing(48, 1), standing(-1)]) {
        const s = said(p, b);
        expect(s).not.toMatch(/[\u2013\u2014]/);
        expect(s.trim().endsWith(".")).toBe(true);
      }
    }
  });
  it("a refusal says what happened and what to do next", () => {
    expect(refusalSentence("TAKEN")).toBe("Someone just took that time, so pick another.");
    for (const c of ["TOO_LATE", "NO_MOVES_LEFT", "STARTED", "something else"]) expect(refusalSentence(c)).toContain("reply to your confirmation email");
  });
});

describe("what the owner reads", () => {
  it("names each choice in title case", () => {
    expect(noticeLabel(0)).toBe("Any Time");
    expect(noticeLabel(24)).toBe("24 Hours Before");
    expect(noticeLabel(48)).toBe("2 Days Before");
    expect(movesLabel(null)).toBe("As Often as They Like");
    expect(movesLabel(1)).toBe("Once");
    expect(movesLabel(0)).toBe("Never");
  });
  it("says the policy back before it is published", () => {
    expect(ownerSentence(DEFAULT_GUEST_POLICY)).toBe("A guest can cancel any time before a meeting starts, and can move it as often as they like");
    expect(ownerSentence({ noticeHours: 24, maxMoves: 0 })).toBe("A guest can cancel until 24 Hours before a meeting, and cannot move it, only cancel");
  });
});
