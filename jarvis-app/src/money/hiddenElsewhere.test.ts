// @vitest-environment jsdom
// fine:88, the sweep (28 December 2026): two amounts that were written past the switch, outside the Finances pages.
import { afterEach, describe, expect, it } from "vitest";
import { HIDDEN_AMOUNT, setAmountsHidden } from "./amountView";
import { docsOf, find, type Sources } from "../search/find";
import { buildReport, type ReportInputs } from "../review/report";
import type { MonthSealData } from "../review/seal";

afterEach(() => setAmountsHidden(false));

const SRC = {
  tasks: [], events: [], notes: [], people: [], projects: [], goals: [], categories: [], accounts: [],
  bills: [{ id: "b1", data: { vendor: "Sample Power Co", amountCents: 8917 } }],
  receipts: [{ id: "r1", data: { vendor: "Sample Hardware", amountCents: 4712 } }],
} as unknown as Sources;
const hit = (q: string, id: string) => find(q, docsOf(SRC), []).hits.find((h) => h.id === id);

describe("the finder's line that says why", () => {
  it("says the amount back while amounts are shown", () => {
    expect(hit("89.17", "b1")?.line).toBe("Amount: $89.17");
  });
  it("still finds a bill and a receipt by their number while amounts are hidden, and does not say the number back", () => {
    setAmountsHidden(true);
    expect(hit("89.17", "b1")?.line).toBe(`Amount: ${HIDDEN_AMOUNT}`);
    expect(hit("47.12", "r1")?.line).toBe(`Amount: ${HIDDEN_AMOUNT}`);
  });
});

describe("the month's report", () => {
  const month = `${new Date().getFullYear() - 1}-08`;
  const seal = {
    month, sealedAt: 1, done: 0, pushed: 0, daysIn: 0, byCategory: {}, bandStart: null, sessions: 0, deposits: 0, saved: 1200, goalsLive: 0, goalsAchieved: 0,
    bandCount: 0, byHour: new Array(24).fill(0), doneByDay: {}, pushedByCategory: {}, slip: null, byPick: [], overrunByCategory: {}, suggestions: {},
    strands: { created: 0, corrected: 0, deleted: 0 }, remindersTicked: 0, deck: { sent: 0, asWritten: 0 }, carried: [],
  } as unknown as MonthSealData;
  const inputs: ReportInputs = { seal, prev: null, categories: [], goals: [], projects: [], workouts: [], openTaskText: () => null, alreadyCapped: false };
  const putAway = () => buildReport(inputs).hero.wins.find((w) => w.name === "Put Away")?.value;

  it("says what was put away, and hides it with every other amount", () => {
    expect(putAway()).toBe("$1,200");
    setAmountsHidden(true);
    expect(putAway()).toBe(HIDDEN_AMOUNT);
  });
});
