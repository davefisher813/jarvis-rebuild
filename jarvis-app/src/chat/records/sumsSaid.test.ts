// Sums said the way people say them (sums.ts, 2 January 2027).
import { describe, expect, it } from "vitest";
import { sum } from "./sums";

describe("a sum with what it is about said first", () => {
  it.each([["the hotel was 640, split it 4 ways", "$160.00 Each"], ["split the hotel 4 ways, it was 640", "$160.00 Each"], ["the hotel was 640, how much is that each for 4 of us", "$160.00 Each"], ["dinner came to $132, divide it between 3", "$44.00 Each"],
    ["if i charge 60 a lesson and do 12 lessons how much is that", "$720.00"], ["12 lessons at 60 each", "$720.00"], ["60 a lesson, 12 lessons", "$720.00"], ["how long is it from 3:15 to 5:40", "2 Hours 25 Minutes"], ["how long is it from 11 to 1", "2 Hours"], ["how many hours are there between 9am and 5pm", "8 Hours"]])("%s", (line, want) => { expect(sum(line)?.[0]).toBe(want); });
  it.each(["the hotel was 640", "split the group 4 ways", "practice is from 5 to 7", "i charge 60 a lesson", "12 lessons this month", "move practice from 5 to 6", "how long is practice"])("is no sum: %s", (line) => { expect(sum(line)).toBeNull(); });
});
