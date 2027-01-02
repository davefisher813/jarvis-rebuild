// THE STOP IN FRONT OF WHEN (stops.ts, 28 December 2026). Dictation writes a comma or a period where he took a breath, and "remind me to call the vet, tomorrow
// at 9" was saved twice. What says only when goes back to what it is about; a stop that says something stays. No date is written down here: the words are.
import { describe, expect, it } from "vitest";
import { noStops } from "./stops";

const JOINED: [string, string][] = [
  ["remind me to call the vet, tomorrow at 9", "remind me to call the vet tomorrow at 9"],
  ["remind me to call the vet. tomorrow. 9 a.m.", "remind me to call the vet tomorrow at 9 a.m."],
  ["remind me. tomorrow at 9 that the roster is due", "remind me tomorrow at 9 that the roster is due"],
  ["remind me tomorrow at 9, to call the vet", "remind me tomorrow at 9 to call the vet"],
  ["remind me, tomorrow, around 7 pm to charge the camera", "remind me tomorrow around 7 pm to charge the camera"],
  ["remind me tomorrow. around noon, to eat", "remind me tomorrow around noon to eat"],
  ["dinner with Marco Friday, around 7", "dinner with Marco Friday around 7"],
  ["move dinner to 8, Friday", "move dinner to 8 Friday"],
  ["move practice. to Monday, I mean Tuesday at 6", "move practice to Monday, I mean Tuesday at 6"],
  ["move dinner to Friday, 8 pm", "move dinner to Friday at 8 pm"],
  ["lesson with Eli, Friday, at 5", "lesson with Eli Friday at 5"],
  ["practice Friday, 5 to 7", "practice Friday 5 to 7"],
  ["lesson with Eli Friday at 5, for an hour", "lesson with Eli Friday at 5 for an hour"],
  ["call the bank, by Friday", "call the bank by Friday"],
  ["pay rent every month, on the 1st at 9", "pay rent every month on the 1st at 9"],
  ["practice Mondays and Wednesdays, 5:30 to 7, starting January 11", "practice Mondays and Wednesdays 5:30 to 7 starting January 11"],
  ["practice is every other, Tuesday now", "practice is every other Tuesday now"],
  ["call mom and dad, tomorrow", "call mom and dad tomorrow"],
  ["call the vet, tomorrow, get milk", "call the vet tomorrow, get milk"],
  ["drop off the kids, at 8, pick them up, at 3", "drop off the kids at 8, pick them up at 3"],
  ["what's on my calendar, tomorrow?", "what's on my calendar tomorrow?"],
];
const LEFT = [
  "practice Monday, Wednesday and Friday at 5", "practice Monday, Wednesday, Friday at 5", "7 pm, dinner with Kim. 8 pm, movie", "Monday, practice at 5. Tuesday, gym at 6",
  "call the vet. tomorrow, get milk", "no, Friday", "no, Friday at 5", "actually, at 6", "ok, tomorrow", "got it, Friday at 5", "dinner Friday, no, Saturday at 7", "remind me at 5, no 6, to call Kim",
  "Saturday, January 2 at 5", "dinner Friday, the 8th", "bench 225, 5, 5, 3", "scores: 5, 7, 9", "lessons at 4, 5 and 6", "Room 4, 5 people", "gas was 41, lunch was 12",
  "the code is 4471, Friday I need it", "I met with Marco, Tuesday was rough", "practice is at 5, at the barn", "add milk, eggs, and bread", "dinner with Kim, Friday at 7, Giannis",
  "text Kim, Friday at 5 works", "tell Marco, tomorrow", "note to self, Friday", "remind me, and tell Kim",
];
describe("a stop in front of when", () => {
  it.each(JOINED)("%s", (said, comes) => { expect(noStops(said)).toBe(comes); });
  it.each(LEFT)("left as it is: %s", (said) => { expect(noStops(said)).toBe(said); });
  it("read twice it is the same", () => { for (const [, comes] of JOINED) expect(noStops(comes)).toBe(comes); });
});
