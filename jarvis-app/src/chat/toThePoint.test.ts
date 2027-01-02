// What he says on the way to it (toThePoint.ts). The first list is lines said the way people talk into a phone, and what is left when the talk around the
// thing is taken off. The second is lines with the same words in them that say something: taken off there, he would have lost what he meant.
import { describe, expect, it } from "vitest";
import { spelled } from "./spelled";
import { toThePoint, noReason } from "./toThePoint";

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
  // How the day is, and then what is on it. Who told him. Why he asks.
  ["Gonna be at the field forever tomorrow we got elite squad 10:30 till 12:30", "tomorrow we have elite squad 10:30 till 12:30"], ["talked to Coach yesterday and he said practice moves indoors in January", "Coach said practice moves indoors in January"], ["is Thursday afternoon taken cause one of the parents is asking for a lesson", "is Thursday afternoon taken"],
  // Talk on the end of an order, why he wants it, and what stops him on the way in.
  ["practice at 5 and dinner at 7 so yeah put both of those on there for me it's gonna be a long one", "practice at 5 and dinner at 7"], ["hit me up at nine so I don't forget", "hit me up at 9"], ["whoa hang on move practice to 5", "move practice to 5"], ["shoot I gotta call the bank", "I gotta call the bank"],
  ["delete all my tasks every last one", "delete all my tasks"], ["they switched it on me practice is at 5", "practice is at 5"], ["what do I have Friday it's Friday", "what do I have Friday"], ["tomorrow at 4 no wait 5 we said 5 PM", "tomorrow at 4 no wait 5 PM"],
  ["I'm a dad asking about Thursday afternoon do I have room for a lesson", "am i free Thursday afternoon"], ["there's people that still owe me stuff I just can't remember who", "who owes me"],
  // A part of the day, by the meal it comes after.
  ["am I open Thursday after lunch", "am I open Thursday in the afternoon"], ["Do I have uh do I have anything Thursday like after lunch like in the afternoon", "Do I have anything Thursday in the afternoon"], ["what do I have Friday after practice", "what do I have Friday"],
  // It is wrong, however he gets there.
  ["The way you just changed it that's not what I wanted", "that's not what I wanted"], ["Ugh I was eating when I said that so it's probably my fault but that's way off", "that's wrong"],
];
const AS_IT_WAS: readonly string[] = [
  "Dinner with Marco Thursday at 7 PM", "Tell Kim that's tomorrow at 5", "Kim said that's going to be Friday", "Looks like practice is on Thursday", "I feel like pizza tonight", "Buy something like the old one", "He said like five people are coming",
  "Call the bank and ask how much is in there", "Ask Marco what time the game is", "Remind me to ask Kim how much the cleats cost", "I forgot what time the game is", "I have practice at 5 tomorrow, what time is dinner", "Put it on my calendar", "Go ahead", "Yeah I did", "So",
  "I'm gonna be late tomorrow", "I'm getting better at this", "I'm doing well today", "I want to start fresh this year", "Something came up at work", "Is practice Thursday or Friday?", "Do I have practice Friday or Saturday?", "Total the receipts", "Put the total in the notes",
  "Call Kim because I can't find the form", "I can't find my keys", "Man the snack bar Saturday", "Like the post from Kim", "Right field drills Tuesday", "Cool down for 10 minutes", "Well check on Thursday", "Look at the roster", "Now and then I run", "what did I forget", "delete what I don't need",
  "lunch with Marco, I mean Kim, tomorrow at noon", "move practice to Monday, I mean Tuesday at 6", "I mean the second one", "like I said", "I guess we'll see", "I guess I'll go to bed", "buy milk and put it in the fridge",
  "I told you this already", "that's not right", "No, Josh Rudd", "wait, not that one",
  "Hold on to the receipts", "shoot 100 free throws", "Buy milk so I don't run out", "call Kim it needs to be today", "text Kim we're gonna be late", "every last one of them came", "is Friday the Friday game", "they switched the time", "do they owe me stuff",
  "remind me after lunch to call Kim", "meet Kim after practice Friday", "that's not what I wanted, move it to 6", "what's after lunch", "talked to Coach yesterday", "gonna be late tomorrow", "Practice at 5, that's not right",
];

describe("why, on the end of an order", () => {
  it.each([["no practice monday, it's a holiday", "no practice monday"], ["no practice monday it's a holiday", "no practice monday"], ["cancel practice monday because the gym is flooded", "cancel practice monday"], ["move practice to tuesday, it's raining", "move practice to tuesday"],
    ["skip practice friday because of the snow.", "skip practice friday."], ["cancel practice monday because Kim is out and text Marco", "cancel practice monday and text Marco"], ["cancel dinner Sunday, Tessa's sick", "cancel dinner Sunday"]])("%s", (said, means) => { expect(noReason(said)).toBe(means); });
  it.each(["text Kim no practice monday because it's a holiday", "add a note that practice is off because of rain", "cancel practice monday", "call Kim because I can't find the form", "delete the one that says it's a holiday", "move it to the holiday weekend"])("leaves alone: %s", (line) => { expect(noReason(line)).toBe(line); });
});
describe("what he says on the way to it", () => {
  it.each(SAID)("%s", (said, means) => { expect(toThePoint(spelled(said), TODAY)).toBe(means); });
  it.each(AS_IT_WAS)("leaves alone: %s", (line) => { expect(toThePoint(line, TODAY)).toBe(line); });
  it("is the same line the second time", () => { for (const [said] of SAID) { const once = toThePoint(spelled(said), TODAY); expect(toThePoint(once, TODAY)).toBe(once); } });
  it("leaves a list and a very long line as he wrote them", () => { expect(toThePoint("so buy milk\nand call Kim", TODAY)).toBe("so buy milk\nand call Kim"); const long = `so ${"we talked about the camp and the field. ".repeat(16)}`; expect(toThePoint(long, TODAY)).toBe(long); });
});
