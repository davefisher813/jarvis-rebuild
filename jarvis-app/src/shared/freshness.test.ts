// 10/10 ITEM 21 (Astra): "Disconnect mail and Money. Numbers retain an as-of stamp. No false all-clear."
import { describe, it, expect } from "vitest";
import { asOf, cannotVouch, FRESH_FOR, isFresh } from "./freshness";

const NOW = new Date(2026, 2, 10, 15, 0).getTime();
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

describe("a limit per source and purpose", () => {
  it("a decision needs newer data than a glance, for every source", () => {
    for (const s of Object.keys(FRESH_FOR) as (keyof typeof FRESH_FOR)[]) expect(FRESH_FOR[s].decide, s).toBeLessThan(FRESH_FOR[s].glance);
  });
  it("mail read three hours ago is fine for a count and not for an all-clear; never read is fresh for nothing", () => {
    expect(isFresh("mail", ago(3 * HOUR), NOW, "glance")).toBe(true);
    expect(isFresh("mail", ago(3 * HOUR), NOW, "decide")).toBe(false);
    expect(isFresh("mail", ago(20 * MIN), NOW, "decide")).toBe(true);
    expect(isFresh("mail", null, NOW, "glance")).toBe(false);
    expect(isFresh("mail", "not a date", NOW, "glance")).toBe(false);
    expect(isFresh("money", ago(10 * DAY), NOW, "glance")).toBe(true);
    expect(isFresh("money", ago(10 * DAY), NOW, "decide")).toBe(false);
  });
  it("says as of when: the time today, the day and time before", () => {
    expect(asOf(ago(20 * MIN), NOW)).toBe("2:40 PM");
    expect(asOf(ago(2 * DAY + 20 * MIN), NOW)).toBe("Mar 8, 2:40 PM");
  });
});

describe("no false all-clear", () => {
  it("vouches when everything was read lately", () => {
    expect(cannotVouch({ mail: [{ state: "connected", lastSuccessfulSyncAt: ago(5 * MIN) }] }, NOW)).toEqual([]);
    expect(cannotVouch({}, NOW)).toEqual([]);
    expect(cannotVouch({ mail: null }, NOW)).toEqual([]);
  });
  it("mail that is disconnected says so, with when it was last read", () => {
    expect(cannotVouch({ mail: [{ state: "error", lastSuccessfulSyncAt: ago(2 * DAY) }, { state: "connected", lastSuccessfulSyncAt: ago(MIN) }] }, NOW))
      .toEqual(["Mail is not connected, last read Mar 8, 3:00 PM."]);
    expect(cannotVouch({ mail: [{ state: "pending_auth", lastSuccessfulSyncAt: null }] }, NOW)).toEqual(["Mail is not connected, and has never been read."]);
  });
  it("mail that is connected and has gone quiet says when it was last read", () => {
    expect(cannotVouch({ mail: [{ state: "connected", lastSuccessfulSyncAt: ago(3 * HOUR) }] }, NOW)).toEqual(["Mail has not been read lately, last read 12:00 PM."]);
  });
  it("assistants that could not be read are their own sentence", () => {
    expect(cannotVouch({ assistantsUnread: true, mail: [{ state: "error", lastSuccessfulSyncAt: null }] }, NOW)).toEqual(["Mail is not connected, and has never been read.", "Your assistants could not be read."]);
  });
});
