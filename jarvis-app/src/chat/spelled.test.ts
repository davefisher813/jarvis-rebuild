// His own spelling, read as he means it (spelled.ts). Every pair is a line he types or says, and the line the readers get. The second list is as much the
// point as the first: words that are also something else, names, links and what is somebody else's have to come back as they were.
import { describe, expect, it } from "vitest";
import { numberSaid, spelled } from "./spelled";

const SPELLED: readonly (readonly [string, string])[] = [
  ["remind me to check the oven in 20", "remind me to check the oven in 20 minutes"], ["remind me in 20 to check the oven", "remind me in 20 minutes to check the oven"], ["ping me in 15", "ping me in 15 minutes"], ["wake me up in 30.", "wake me up in 30 minutes."], ["set a timer for 10", "set a timer for 10 minutes"],
  ["timer 20", "timer for 20 minutes"], ["timer for 15 for the pasta", "timer for 15 minutes for the pasta"],
  // Days, however short, and the apostrophe a thumb leaves out.
  ["whats tmrw look like", "what's tomorrow look like"], ["tomorrows sched pls", "tomorrow's schedule please"], ["pay electric bill fri", "pay electric bill Friday"], ["dentist thurs at 9", "dentist Thursday at 9"],
  ["dont let me forget the gym bag 2nite", "don't let me forget the gym bag tonight"], ["whats on sat", "what's on Saturday"], ["pay rent mon", "pay rent Monday"], ["is there practice this wed", "is there practice this Wednesday"], ["sat morning run", "Saturday morning run"],
  // Words.
  ["remind me abt the van b4 noon", "remind me about the van before noon"], ["txt marco practice is at 5", "text marco practice is at 5"], ["resched practice", "reschedule practice"], ["i wanna move it", "I want to move it"], ["what do u know abt kim", "what do you know about kim"],
  ["what r my bills", "what are my bills"], ["whats the score rn?", "what's the score right now?"], ["mom n dad friday", "mom and dad friday"],
  // Said while he thinks.
  ["uh take that back", "take that back"], ["remind me to, um, call the bank", "remind me to, call the bank"], ["add milk, like, to my list", "add milk to my list"],
  // The one that is meant is the one that fits what comes after it.
  ["ill call him tomorrow", "I'll call him tomorrow"], ["and ill text you", "and I'll text you"], ["id like to move it", "I'd like to move it"], ["coach said were moving practice", "coach said we're moving practice"], ["its on friday", "it's on friday"], ["lets do 5", "let's do 5"], ["last weeks spending", "last week's spending"],
  // The app's own long words, one slip out. A name with a capital is a name, and a real word is that word.
  ["last tuesday what was on my calender", "last tuesday what was on my calendar"], ["about janurary did anybody answer me", "about January did anybody answer me"], ["need my apointment moved", "need my appointment moved"], ["whats the most importnat thing", "what's the most important thing"], ["dentist appt wensday", "dentist appointment Wednesday"], ["my dentist appt is thurs", "my dentist appointment is Thursday"],
  // Little ones left short.
  ["check em off", "check them off"], ["checking acct balance", "checking account balance"], ["lunch w Marco", "lunch with Marco"], ["remind me text coach, n whats on friday", "remind me text coach, and what's on friday"],
  // An hour said in words, and how long.
  ["remind me at nine to call the bank", "remind me at 9 to call the bank"], ["move practice to five", "move practice to 5"], ["dinner at like seven tomorrow", "dinner at 7 tomorrow"], ["practice at four, no, five", "practice at 4, no, 5"], ["what do i owe this mo", "what do I owe this month"], ["how many min in 3 hours", "how many minutes in 3 hours"],
  ["add milk... and bread", "add milk, and bread"],
  // What it costs a month, said without the word dollars, and days run together that come round every week.
  ["it's twelve ninety nine a month", "it's $12.99 a month"], ["it costs me fifteen a month", "it costs me $15 a month"], ["walt's cell #", "walt's cell number"], ["remind me like eight to stretch", "remind me at 8 to stretch"],
  ["lifting Monday Wednesday Friday at six every week", "lifting every Monday, Wednesday and Friday at 6"], ["the weekend of the twenty third", "the weekend of the 23rd"],
  // A clock and a sum.
  ["practice at 5p", "practice at 5pm"], ["game at 9a", "game at 9am"], ["call kim fri pm", "call kim Friday afternoon"], ["spent forty two bucks on gas", "spent $42 on gas"], ["paid a hundred and fifty dollars for cleats", "paid $150 for cleats"], ["1st thing tmrw", "first thing tomorrow"],
];
const AS_IT_WAS: readonly string[] = [
  "remind me in 20 minutes", "remind me in 2 days", "remind me to park in 20A", "I parked in 45", "score 20 in the first half", "remind me in 2027", "remind me to come in 10 people deep", "set a timer for 10 seconds", "timer 20 seconds",
  "Call Marco tomorrow", "the kids sat down", "my son is ill", "we were moving the couch", "its color is red", "the sun is out", "wed the couple in June", "email u@x.example", "see https://x.example/tmrw", "@fri is his handle", "the U of M game", "bring 2 lets of paper", "w/ Kim at 5", "R and D meeting Friday",
  "look at one of them", "switch to one of the others", "change the lineup to three guards", "Mo is coming", "at one point I was going to quit", "dinner at Five Guys",
  "Calder is coming", "my Calendar app", "w is the letter", "the em dash", "remainder of the roster", "an important man", "an RN is coming at 9", "I like, need three", "you know the one", "vitamin a at 9", "9a is the gate", "id 4471", "Sat, Dec 26", "ID like that is fake",
];

describe("his own spelling", () => {
  it.each(SPELLED)("%s", (said, means) => { expect(spelled(said)).toBe(means); });
  it.each(AS_IT_WAS)("leaves alone: %s", (line) => { expect(spelled(line)).toBe(line); });
  it("is the same line the second time", () => { for (const [said] of SPELLED) expect(spelled(spelled(said))).toBe(spelled(said)); });
  it("keeps a line that is only a sound, and every line break", () => { expect(spelled("uh")).toBe("uh"); expect(spelled("call kim fri\nbuy milk tmrw")).toBe("call kim Friday\nbuy milk tomorrow"); });
  it("keeps his capitals and his shouting", () => { expect(spelled("Tmrw I run")).toBe("Tomorrow I run"); expect(spelled("DONT DELETE IT")).toBe("DON'T DELETE IT"); });
  it("counts what he counts out loud, and only that", () => { expect(numberSaid("forty two")).toBe(42); expect(numberSaid("a hundred and fifty")).toBe(150); expect(numberSaid("two thousand five hundred")).toBe(2500); expect(numberSaid("five thirty")).toBeNull(); expect(numberSaid("twenty eleven")).toBeNull(); });
});
