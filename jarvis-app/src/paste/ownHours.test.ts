// EACH DAY WITH ITS OWN HOUR, AND A NOTE KEPT WHOLE (2 January 2027; parts.ts). "Practice Mondays at 6 and Wednesdays at 7" was one event called "Practice Wednesdays at 7",
// and half of a note was kept with the other half on his calendar.
import { describe, expect, it } from "vitest";
import { HE_DID, hasOwnHours, splitParts } from "./parts";

const DAY = "2026-12-26", cut = (l: string) => splitParts(l, DAY)?.map((p) => p.text) ?? null;
describe("each day with its own hour is its own", () => {
  it.each([
    ["practice mondays at 6 and wednesdays at 7", ["practice mondays at 6", "practice wednesdays at 7"]],
    ["practice at 6 on mondays and 7 on wednesdays", ["practice at 6 on mondays", "practice at 7 on wednesdays"]],
    ["practice monday at 6, wednesday at 7, friday at 5 every week", ["practice monday at 6 every week", "practice wednesday at 7 every week", "practice friday at 5 every week"]],
    ["lifting monday wednesday friday at 6 and saturdays at 9", ["lifting every monday, wednesday and friday at 6", "lifting saturdays at 9"]],
    ["team lift mondays 6 to 7 and thursdays 7 to 8", ["team lift mondays 6 to 7", "team lift thursdays 7 to 8"]],
    ["practice mondays at 6pm and wednesdays at 7 p.m. at the rec", ["practice mondays at 6pm at the rec", "practice wednesdays at 7 p.m. at the rec"]],
    ["remind me to stretch mondays at 7 and fridays at 8", ["remind me to stretch mondays at 7", "remind me to stretch fridays at 8"]],
  ])("%s", (l, parts) => { expect(cut(l)).toEqual(parts); });
  it.each(["practice mondays and wednesdays at 6", "dentist at 3 monday and haircut at 5 tuesday", "practice monday at 5 and wednesdays at 6", "mondays at 6 and wednesdays at 7", "practice mondays at 6", "call Kim mondays and Marco fridays"])("is not that: %s", (l) => { expect(hasOwnHours(l)).toBe(false); });
  // What he says to somebody, keeps, or moves is never taken apart.
  it.each(["tell the parents practice is mondays at 6 and wednesdays at 7", "remember practice is mondays at 6 and wednesdays at 7", "move practice to mondays at 6 and wednesdays at 7", "Marco said practice is mondays at 6 and wednesdays at 7"])("stays whole: %s", (l) => { expect(hasOwnHours(l)).toBe(true); expect(cut(l)?.[0] ?? l).not.toBe("practice mondays at 6"); expect((cut(l) ?? []).length).toBeLessThan(2); });
});
describe("a note is all of what he said, until he orders something", () => {
  it.each(["note: the printer on Main closes at 6 on weekdays and noon on saturdays", "note: practice is 5 to 7 and film is at 8", "idea: practice at 6 on mondays and games on fridays", "note: call the printer and buy cones", "note to self Kim is out friday and Marco covers at 5"])("%s", (l) => { expect(cut(l)).toBeNull(); });
  it("what he orders after it is its own", () => { expect(cut("note: gate code is 4417 and remind me to change it friday")).toHaveLength(2); expect(cut("note: gate code is 4417, and add buy cones")).toHaveLength(2); });
});
// What he did says what it was done to. A name that ends like one is somebody, and a word that is the same before and after is to do.
describe("what he did, with no I in front of it", () => {
  it.each(["skipped my meds", "missed the bus", "forgot the keys", "lost my wallet", "dropped the kids off"])("did: %s", (l) => { expect(HE_DID.test(l)).toBe(true); });
  it.each(["Fred the plumber is coming", "Jared my new coach starts monday", "Alfred the cat needs food", "feed the dog", "shred the old files", "weed the garden", "need the van friday"])("did not: %s", (l) => { expect(HE_DID.test(l)).toBe(false); });
});
