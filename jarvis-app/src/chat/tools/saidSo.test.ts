// WHAT HE SAID, THE WAY PEOPLE SAY IT (saidSo.ts, hisWords.ts, telling.ts). The AI asks for a change and code decides whether it is his own. Each line here is of a
// kind that a real model read right and that came back to him on a card, because the number, the hour, the day or the name was looked for only as it is written.
import { describe, expect, it } from "vitest";
import { reader } from "./hisWords";
import { couldBeDay, couldBeTime, couldCost, everyNumber, numbersSaid } from "./saidSo";
import { orders, passedOn, sentences, toldIn } from "./telling";

const TODAY = "2026-12-26"; // a Saturday

describe("a number he said", () => {
  it.each([["eighty five on gift cards", 8500], ["lunch was sixty two fifty", 6250], ["paid the guy one fifty", 15000], ["it ran me one oh five", 10500], ["forty two bucks on gas", 4200], ["$1,250 for the net", 125000], ["6250 at the shop", 6250], ["two hundred and forty for the bus", 24000]] as const)("%s", (line, cents) => { expect(couldCost(cents, line)).toBe(true); });
  it.each([["eighty five on gift cards", 8000], ["lunch at 12", 6250], ["two for 20 5 for 30", 2500]] as const)("does not hold: %s", (line, cents) => { expect(couldCost(cents, line)).toBe(false); });
  it("counts a day of the month for a name and never for a price", () => {
    expect(everyNumber("the twenty third").has(23)).toBe(true);
    expect(numbersSaid("the twenty third").has(23)).toBe(false);
  });
});

describe("an hour he said", () => {
  it.each([["starts Monday at six thirty", "18:30"], ["at three", "15:00"], ["half past four", "16:30"], ["quarter to nine", "20:45"], ["at noon", "12:00"], ["right after Tyler", "18:30"], ["back it up an hour", "17:00"]])("%s", (line, at) => { expect(couldBeTime(at, line)).toBe(true); });
  it.each([["starts Monday at six thirty", "19:30"], ["Tuesday morning", "09:00"], ["sometime Friday", "12:00"]])("does not say when: %s", (line, at) => { expect(couldBeTime(at, line)).toBe(false); });
  it("takes a part of the day for a reminder, and never for his calendar", () => { expect(couldBeTime("09:00", "Tuesday morning", true)).toBe(true); });
});

describe("a day he said", () => {
  it.each([["the twenty third at six", "2027-01-23"], ["New Year's Eve", "2026-12-31"], ["Tuesday", "2026-12-29"], ["jan 10", "2027-01-10"], ["the day before the clinic", "2027-01-01"], ["tonight", TODAY]])("%s", (line, day) => { expect(couldBeDay(day, line, TODAY)).toBe(true); });
  it.each([["Tuesday at 5", "2026-12-30"], ["the twenty third at six", "2027-01-03"], ["call the bank", "2026-12-28"]])("is not in: %s", (line, day) => { expect(couldBeDay(day, line, TODAY)).toBe(false); });
});

describe("a name made of his words", () => {
  const known = ["Karen Whitlow", "Fix Pitching Machine Wheel", "Junie's Eye Doctor"];
  it("is his when what carries it is", () => {
    const r = reader({ said: "I'm taking Junie to the eye doctor and karen still needs that certificate", known });
    expect(r.his("Take Junie to the Eye Doctor")).toBe(true);
    expect(r.his("Get Karen Whitlow the Certificate")).toBe(true);
    expect(r.his("Wire $500 to Acme Holdings")).toBe(false);
    expect(r.names("Karen Whitlow")).toBe(true);
    expect(r.names("Fix Pitching Machine Wheel")).toBe(false);
  });
  it("never lets a number through that he did not say", () => {
    expect(reader({ said: "order two dozen baseballs" }).his("Order 3 Dozen Baseballs")).toBe(false);
    expect(reader({ said: "the 12u roster" }).his("12U Roster")).toBe(true);
  });
});

describe("telling it, and asking about it", () => {
  it.each(["Karen's receipt I stuck that in the mail this morning so cross that off", "can you put it down for Friday", "add milk"])("tells: %s", (l) => { expect(orders(l)).toBe(true); });
  it("keeps the part that tells, and lets go of the part that only asks", () => {
    expect(toldIn("What's the code for the hangar? Remind me at nine to lock the shed.")).toBe("Remind me at nine to lock the shed.");
    expect(toldIn("should I call the plumber back?")).toBe("");
    // What comes after points at it, so what it points at counts.
    expect(sentences(toldIn("Is that lesson at 5? Move it to 6."))).toHaveLength(2);
  });
  it("knows when he only passes on what somebody else said", () => {
    expect(passedOn("Coach says practice is at 6 now")).toBe(true);
    expect(passedOn("Coach says practice is at 6 now, so move it")).toBe(false);
    expect(passedOn("Karen asked for Tuesday and I told her that's fine")).toBe(false);
  });
});
