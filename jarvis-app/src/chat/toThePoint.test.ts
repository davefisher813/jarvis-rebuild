// What he says on the way to it (toThePoint.ts). The first list is lines said the way people talk into a phone, and what is left when the talk around the
// thing is taken off. The second is lines with the same words in them that say something: taken off there, he would have lost what he meant.
import { describe, expect, it } from "vitest";
import { spelled } from "./spelled";
import { toThePoint } from "./toThePoint";

const TODAY = "2026-12-26";
const SAID: readonly (readonly [string, string])[] = [
  // Said to the app, and not about the thing.
  ["yeah go ahead and get rid of the last one for me I don't need that anymore", "get rid of the last one for me"], ["real quick, add milk to my list", "add milk to my list"], ["you know what, call the bank", "call the bank"], ["go in there and change it to 5", "change it to 5"],
  ["so we gotta get the electric paid and I'm gonna do that on Friday", "we gotta get the electric paid on Friday"], ["what am I sitting at in my checking account like how much money is in there", "what am I sitting at in my checking account"],
  // When it is, in a clause of its own.
  ["yeah so I'm gonna be meeting up with Marco and that's tomorrow at 5 PM so go ahead and put that in there", "meeting with Marco tomorrow at 5 PM"], ["I'm having lunch with Kim and it's gonna be Friday at noon", "lunch with Kim Friday at noon"],
  ["I have an elite squad workout tomorrow and that's 10:30 to 12:30", "I have an elite squad workout tomorrow 10:30 to 12:30"], ["practice is moving inside and that's for January", "practice is moving inside for January"],
  // How he is, and then what he asks or wants.
  ["man I have totally lost track this week can you tell me what day we're on", "can you tell me what day we're on"], ["alright I'm about to go to bed so what's the very first thing I have tomorrow", "what's the very first thing I have tomorrow"], ["I just wanna start fresh so go ahead and delete every single task", "delete every single task"],
  ["can you tell me what that email's talking about I haven't had a chance to open it", "can you tell me what that email's talking about"], ["remind me about the bag cause I'm gonna forget", "remind me about the bag"],
  // Asked twice, and the plainer one is kept.
  ["who still has to get back to me like who all am I waiting on right now", "who all am I waiting on right now"], ["am I free Thursday afternoon or do I have something going on", "am I free Thursday afternoon"], ["am I done or is there more stuff to do today", "am I done today"],
  ["how much did I spend on food this month like all together", "how much did I spend on food this month"],
];
const AS_IT_WAS: readonly string[] = [
  "Dinner with Marco Thursday at 7 PM", "Tell Kim that's tomorrow at 5", "Kim said that's going to be Friday", "Looks like practice is on Thursday", "I feel like pizza tonight", "Buy something like the old one", "He said like five people are coming",
  "Call the bank and ask how much is in there", "Ask Marco what time the game is", "Remind me to ask Kim how much the cleats cost", "I forgot what time the game is", "I have practice at 5 tomorrow, what time is dinner", "Put it on my calendar", "Go ahead", "Yeah I did", "So",
  "I'm gonna be late tomorrow", "I'm getting better at this", "I'm doing well today", "I want to start fresh this year", "Something came up at work", "Is practice Thursday or Friday?", "Do I have practice Friday or Saturday?", "Total the receipts", "Put the total in the notes",
  "Call Kim because I can't find the form", "I can't find my keys", "Man the snack bar Saturday", "Like the post from Kim", "Right field drills Tuesday", "Cool down for 10 minutes", "Well check on Thursday", "Look at the roster", "Now and then I run", "what did I forget", "delete what I don't need",
  "I told you this already", "that's not right", "No, Josh Rudd", "wait, not that one",
];

describe("what he says on the way to it", () => {
  it.each(SAID)("%s", (said, means) => { expect(toThePoint(spelled(said), TODAY)).toBe(means); });
  it.each(AS_IT_WAS)("leaves alone: %s", (line) => { expect(toThePoint(line, TODAY)).toBe(line); });
  it("is the same line the second time", () => { for (const [said] of SAID) { const once = toThePoint(spelled(said), TODAY); expect(toThePoint(once, TODAY)).toBe(once); } });
  it("leaves a list and a very long line as he wrote them", () => { expect(toThePoint("so buy milk\nand call Kim", TODAY)).toBe("so buy milk\nand call Kim"); const long = `so ${"we talked about the camp and the field. ".repeat(16)}`; expect(toThePoint(long, TODAY)).toBe(long); });
});
