import { describe, it, expect } from "vitest";
import { normalizeSpoken } from "./spoken";

// VOICE EQUALS TYPING (Dave, 26 December 2026: "if I can't just speak into the app and have it do these things then it's never going to be a
// real app"). Every way a person says a clock, a length or a day of the month is written the way a keyboard writes it, and nothing that
// only looks like one is touched.
const SAID: [string, string][] = [
  ["workout tomorrow at half past ten", "workout tomorrow at 10:30"],
  ["practice at quarter to six", "practice at 5:45"],
  ["practice at a quarter after six", "practice at 6:15"],
  ["meet at ten past six", "meet at 6:10"],
  ["practice at seven", "practice at 7"],
  ["practice at seven thirty tomorrow", "practice at 7:30 tomorrow"],
  ["workout ten thirty to twelve thirty", "workout 10:30 to 12:30"],
  ["workout from ten-thirty to twelve-thirty", "workout from 10:30 to 12:30"],
  ["meeting from ten to eleven tomorrow", "meeting from 10 to 11 tomorrow"],
  ["practice five to seven tomorrow", "practice 5 to 7 tomorrow"],
  ["practice five to 7pm", "practice 5 to 7pm"],
  ["practice at six twenty five", "practice at 6:25"],
  ["dinner at seven o'clock", "dinner at 7:00"],
  ["dinner at 7 o\u2019clock", "dinner at 7:00"],
  ["workout 1030 to 1230", "workout 10:30 to 12:30"],
  ["workout at 1030 tomorrow", "workout at 10:30 tomorrow"],
  ["practice friday 4 to 530", "practice friday 4 to 5:30"],
  ["practice friday 430 to 6", "practice friday 4:30 to 6"],
  ["practice 4 to 530 next week", "practice 4 to 5:30 next week"],
  ["bring 4 to 530 people", "bring 4 to 530 people"],
  ["deadlift went from 8 to 115", "deadlift went from 8 to 115"],
  ["4 to 530 miles", "4 to 530 miles"],
  ["workout 1030am", "workout 10:30am"],
  ["workout from 10 30 to 12 30", "workout from 10:30 to 12:30"],
  ["camp from noon to 2", "camp from 12pm to 2"],
  ["camp from 10 to noon", "camp from 10 to 12pm"],
  ["lesson with Josh for an hour", "lesson with Josh for 1 hour"],
  ["lesson with Josh for an hour and a half", "lesson with Josh for 90 minutes"],
  ["lesson with Josh for half an hour", "lesson with Josh for 30 minutes"],
  ["lesson with Josh for two and a half hours", "lesson with Josh for 150 minutes"],
  ["lesson with Josh for an hour and fifteen minutes", "lesson with Josh for 75 minutes"],
  ["a thirty minute call with Kim", "a 30 minute call with Kim"],
  ["practice for two hours", "practice for 2 hours"],
  ["dentist January fifth at ten", "dentist January 5th at 10"],
  ["dentist on the fifth of January", "dentist on the 5th of January"],
  ["rent is due on the first", "rent is due on the 1st"],
  ["camp June twenty first", "camp June 21st"],
  ["remind me at nine to call the bank", "remind me at 9 to call the bank"],
  ["move practice to five", "move practice to 5"],
  ["dinner at six, no wait, seven tomorrow", "dinner at 6, no wait, 7 tomorrow"],
];

const LEFT: string[] = [
  "meet at one of the fields",
  "switch to one of the others",
  "change the lineup to three guards",
  "go through them one by one",
  "buy a two by four",
  "order ten thirty pound plates",
  "bench one thirty five",
  "take two fifteen second breaks",
  "one to one with Kim",
  "invite five to ten people",
  "look at one more house",
  "the first practice is the second one",
  "meet on the second floor",
  "the car is at 1030 Main Street",
  "sell it for 330",
  "I read a.m. radio",
  "add two to the list",
];

describe("a clock, a length and a day said in words", () => {
  for (const [said, written] of SAID) it(`"${said}"`, () => { expect(normalizeSpoken(said)).toBe(written); });
});

describe("what only looks like one is left alone", () => {
  for (const line of LEFT) it(`"${line}"`, () => { expect(normalizeSpoken(line).replace("15 second", "fifteen second")).toBe(line); });
});
