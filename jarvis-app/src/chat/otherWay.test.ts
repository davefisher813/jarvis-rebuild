// The same thing, said another way round (otherWay.ts). What is held here is the shape: the line he says, and the line the readers already know. The second
// list is lines that look like one of the shapes and are not: turned round, each of them would have been filed as something he did not say.
import { describe, expect, it } from "vitest";
import { otherWay } from "./otherWay";
import { spelled } from "./spelled";

const TURNED: readonly (readonly [string, string])[] = [
  // To be reminded: the thing first, the time first, the small words left out.
  ["at 9 i need to call the bank dont let me forget", "remind me at 9 to call the bank"], ["remind me 9 call bank", "remind me at 9 to call bank"], ["the gym bag is in the car so remind me about it tonight", "the gym bag is in the car, remind me tonight"], ["bank call reminder at 9", "remind me at 9 about bank call"],
  ["can you remind me at 9 to call the bank?", "remind me at 9 to call the bank"], ["remind me when i leave tonight about the gym bag", "remind me tonight about the gym bag"], ["remind me text coach", "remind me to text coach"],
  // Why he is saying it, and then what he wants.
  ["practice ran late remind me to text coach", "practice ran late, remind me to text coach"], ["late practice tonight dont let me forget to text coach", "remind me tonight to text coach"], ["big game friday remind me to charge the camera thursday", "remind me to charge the camera Thursday"], ["my phone bill is way too high, find me a cheaper plan", "find me a cheaper plan"],
  // What to do with what he just said.
  ["paid 42 for gas, log it", "paid 42 for gas"], ["the gate code is 4471 write that down", "the gate code is 4471"], ["thinking about a summer camp in august, save that as an idea", "idea: a summer camp in august"], ["need a flight to boston, book it", "book me a flight to boston"], ["we need more baseballs order some", "order more baseballs"], ["practice is at 5 now, move it", "move practice to 5"],
  ["i finished the top two, you can mark those done", "mark the first two done"], ["not doing anything friday, cancel it all", "cancel everything Friday"],
  // The day first, and put down for.
  ["friday i need to pay the power bill", "i need to pay the power bill Friday"], ["put marco down for tomorrow at 5", "Marco tomorrow at 5"], ["schedule me with marco friday at 5", "marco Friday at 5"], ["add two things for tomorrow, a workout from 10:30 to 12:30 and a lesson at 1", "tomorrow a workout from 10:30 to 12:30 and a lesson at 1"],
  // To keep.
  ["i got an idea, summer camp in august", "idea: summer camp in august"], ["make a note, coach said practice is indoors", "note: coach said practice is indoors"], ["put down that i paid 42 for gas", "i paid 42 for gas"],
  // A time, and one word left out.
  ["actually lets do 530", "actually 5:30"], ["wait 6 instead", "actually 6"], ["resched practice 5", "move practice to 5"], ["move the session 5:30", "move the session to 5:30"],
  // The last one, however he says it.
  ["get rid of the most recent task", "delete the last one"], ["scratch the last one i put in", "delete the last one"],
  ["last one delete", "delete the last one"], ["that last one can go, take it off", "delete the last one"],
  // The thing first, and what to do with it after.
  ["My tasks, delete all of them", "delete all of my tasks"], ["Everything I've got Friday, cancel it", "cancel everything Friday"], ["The game that's on right now, what's the score", "what's the score of the game that's on right now?"], ["My next thing, how long do I have before it starts", "how long do I have before my next thing starts?"],
  ["That email, what's in it", "what's in that email?"], ["In my checking account how much do I have", "how much do I have in my checking account"], ["First two are finished, check em off", "mark the first two done"], ["flight to boston, book it", "book me a flight to boston"], ["That last change, undo it", "undo that last change"],
  ["electric bill fri, gotta pay it", "pay electric bill Friday"], ["need more baseballs ordered", "order more baseballs"],
  // A new time, and the thing it is for.
  ["practice at 5 instead", "move practice to 5"], ["5 o'clock for practice now, move it", "move practice to 5:00"],
  // What is to be said, and who to.
  ["can you send a text over to Marco for me and just say that I'm running late?", "text Marco that I'm running late"], ["I'm running late, text Marco that", "text Marco that I'm running late"], ["Marco needs a text that says I paid 42", "text Marco that I paid 42"],
  ["get a text out to Marco and just say in there that I paid 42 bucks", "text Marco that I paid 42 bucks"], ["Coach is gonna need to know the new time so can you put that in an email and send it", "email Coach the new time"], ["The new time, email that over to Coach", "email Coach the new time"],
  // What he paid, said the other way round.
  ["42 bucks went to gas", "spent 42 bucks on gas"], ["42 bucks, that's what I paid", "i paid 42 bucks"], ["I just paid out 42 bucks", "I just paid 42 bucks"],
  // Who told him.
  ["practice inside for January per coach", "coach said practice inside for January"], ["For January practice is going indoors, Coach told me", "Coach said practice is going indoors for January"],
  // What he has to do, and when to be reminded of it.
  ["I gotta call the bank, can you give me a reminder at 9?", "remind me at 9 to call the bank"],
  // To be reminded, whatever he calls it.
  ["ping me at 9 about the bank", "remind me at 9 about the bank"], ["nudge me at 9 to call the bank", "remind me at 9 to call the bank"], ["give me a heads up at 9 to call the bank", "remind me at 9 to call the bank"], ["can you ping me tonight about the gym bag", "remind me tonight about the gym bag"],
  // Where it goes, on the end of what it is: no part of its name.
  ["dinner with Marco Friday at 7, put it on my calendar", "dinner with Marco Friday at 7"], ["dinner with Marco Friday at 7 add it to my calendar", "dinner with Marco Friday at 7"], ["marco tmrw 5pm add to calendar", "marco tomorrow 5pm"], ["I need milk, put it on the list", "add milk to my list"], ["get milk on my list", "add milk to my list"], ["throw milk on the list", "add milk to my list"], ["we're out of eggs, stick them on the grocery list", "add eggs to my grocery list"],
  // One time in place of another.
  ["practice at 5 instead of 4", "move practice to 5"], ["practice 5 o'clock instead of what it says now fix it", "move practice to 5:00"],
  // To be paid, and what he paid.
  ["By Friday the electric bill it's gotta be paid", "the electric bill has to be paid by Friday"], ["gas just now 42 bucks", "spent 42 bucks on gas"], ["42 bucks is what I ended up paying", "i paid 42 bucks"],
  // One thing and when to be told of it; two things, and the second is about the first.
  ["call the bank, remind me at 9", "remind me at 9 to call the bank"], ["call the bank, hit me up at 9", "remind me at 9 to call the bank"], ["I gotta call the bank so um hit me up at nine", "remind me at 9 to call the bank"], ["shoot me a text at 5 to call Kim", "remind me at 5 to call Kim"],
  ["Dinner with Kim at 7, remind me at 6", "Dinner with Kim at 7, remind me at 6 about Dinner with Kim"], ["pick up the kids at three thirty, remind me at three", "pick up the kids at 3:30, remind me at 3 to pick up the kids"],
  ["practice went way over today so remind me I gotta text Coach", "practice went way over today, remind me I gotta text Coach"],
  // Its new time, and "now" is what says it was another.
  ["practice is gonna be at five now", "move practice to 5"], ["practice starts at 6 now", "move practice to 6"],
  // Every word he has for clearing a day.
  ["scrap everything Friday", "cancel everything Friday"], ["I'm not gonna do anything Friday so nix it all", "cancel everything Friday"], ["call it all off Friday", "cancel everything Friday"], ["ditch whatever I've got going on Friday", "cancel everything Friday"],
  // Money he says he is out, and what it was for.
  ["just filled the truck up and that was $42 for gas", "spent $42 on gas"], ["I just dropped $42 at the shop", "I just spent $42 at the shop"],
  // Low on it, none in the house, and starting over.
  ["we're getting real low on baseballs so I gotta get some more ordered", "I need to order more baseballs"], ["we're running low on baseballs so we gotta get some more of those ordered", "I need to order more baseballs"], ["we gotta order more baseballs", "I need to order more baseballs"], ["we need to call the bank", "I need to call the bank"], ["so we have to email the parents Friday", "so I need to email the parents Friday"], ["we don't have any milk at the house", "we're out of milk"], ["my whole to do list is a mess just wipe it all out I'm starting over", "delete all my tasks"],
  ["Just got off the phone with Marco and we're gonna meet up tomorrow at 5", "meet up with Marco tomorrow at 5"], ["I already took care of those top two", "mark the first two done"],
  ["I'm sitting here thinking what if we did a pitching camp in August, hold onto that", "idea: a pitching camp in August"],
  // To keep, and to tick.
  ["idea pitching camp in aug dont lose it", "idea: pitching camp in August"], ["that's an idea, pitching camp in August", "idea: pitching camp in August"], ["call the bank dont forget it", "call the bank"], ["check off 1st 2 on my list", "mark the first 2 done"], ["top two on the list they're finished so cross em off", "mark the first two done"],
  // Somebody to call, something to find.
  ["look for cheaper cell plan", "find me a cheaper cell plan"],
  // The button's own words, and a thing taken back (28 December 2026).
  ["mark read twelve books achieved", "mark read twelve books done"], ["Mark my Read Twelve Books goal as achieved", "mark my Read Twelve Books goal done"], ["set the marathon goal to accomplished", "mark the marathon goal done"],
  ["read twelve books is achieved", "read twelve books is done"], ["unfinish buy milk", "reopen buy milk"], ["I didn't mean to finish buy milk", "reopen buy milk"], ["oops I didn't mean to check off the report", "reopen the report"],
  ["I checked off buy milk by accident", "reopen buy milk"], ["oops, checked buy milk off by mistake", "reopen buy milk"], ["I accidentally marked the report done", "reopen the report"], ["I deleted buy milk by accident", "undelete buy milk"],
  ["shoot I accidentally deleted the dentist can you put it back", "undelete the dentist"], ["I shouldn't have deleted the camp ideas note", "undelete the camp ideas note"], ["the dentist got deleted by mistake", "undelete the dentist"], ["I deleted it by accident", "put it back"], ["deleted the wrong one by accident", "put it back"],
  ["not done", "mark it not done"], ["I didn't mean to delete buy milk", "undelete buy milk"], ["whoops, i never meant to delete the camp ideas note", "undelete the camp ideas note"], ["I didn't mean to delete it", "put it back"], ["restore it", "put it back"],
  ["ring the dentist and move my appointment", "call the dentist and move my appointment"], ["give marco a call tomorrow", "call marco tomorrow"], ["look around for a phone plan that costs less", "find me a phone plan that costs less"],
];
const AS_IT_WAS: readonly string[] = [
  "I achieved a lot today", "what did we accomplish", "the goal is to get it achieved by Friday", "it's not done yet", "the report is not done", "restore buy milk", "bring back buy milk", "I didn't mean to be rude", "I didn't mean to delete", "not done with the report yet",
  "I threw away my retainer by accident", "I closed the garage by accident", "I removed Kim from the roster by accident", "I checked the wrong box by accident", "I ran into Marco by accident", "by accident I found a great gym",
  "mark the calendar", "nothing was achieved", "undelete buy milk", "he never meant to finish it",
  "Buy milk", "Call Marco tomorrow at 5", "Remind me 2 days before the game", "remind me at 9 to call the bank", "Tell Kim to remind me about the roster", "move court 5", "move practice to 4, sorry, 6", "push practice to 4 no wait 6", "push practice 15", "change page 5", "book club at 7", "order of events for Friday", "the last one was the best", "Practice is at 5 now",
  "Tomorrow I have an elite squad workout from 10:30 to 12:30 and then a lesson with Ryan Lem from 12:30 to 1:30", "Friday I have a doctor appointment at 9", "is it too late to cancel", "put your finger on it", "Kim said practice ran late", "what did I decide about the logo", "idea board for the gym", "Late practice tonight at 8", "a big day for Kim", "give Kim a gift card",
  "At 5pm I have Marco tomorrow", "$20 per kid", "Marco needs a ride", "Kim wants a new bat", "Coach needs to know if I'm coming", "email it to Coach", "text that picture to Marco", "Practice is at 5, bring the bag", "the tasks for Friday are done", "My truck, the blue one", "the last one in locks up", "I need a new glove", "Friday's game is the last one",
  "call it a day", "do it Friday instead", "phone Kim about the $40", "i need to order more baseballs", "can you tell me what is on Friday?", "should i move practice to 5 or 6?", "save the date for the wedding is May 2",
  "tell Marco to ping me at 9", "ask Kim to hit me up at 9", "Kim hit me up yesterday", "hit me up", "shoot me a text", "practice is gonna be at the park now", "the game is gonna be fun now", "dinner's gonna be late now", "scrap the old roster", "drop Kim off Friday", "kill time Friday", "they quoted me and that was $42 for gas", "I dropped 42 pounds", "I dropped my phone",
  "we're low on time so I gotta get going", "we need to talk", "we need to win Friday", "we have to be there at 5 tomorrow", "we need to get better", "we need to order pizza or tacos?", "we should call the bank", "we don't have any kids at the house", "we don't have any practice Friday", "my to do list is a mess", "I took care of the kids", "I wonder what if he says no", "the roster has to be done", "talked to Marco and we're good",
  "look for my keys", "get the kids on the bus", "put the chairs on the lawn", "things I want to add to my list", "idea session with Kim Friday at 3", "should I put it on my calendar", "what did I put on my calendar", "get the tarp off the field", "we meet at 5 instead of practice", "Ping pong with Kim Friday at 7",
];

describe("said another way round", () => {
  it.each(TURNED)("%s", (said, means) => { expect(otherWay(spelled(said)).toLowerCase()).toBe(means.toLowerCase()); });
  it.each(AS_IT_WAS)("leaves alone: %s", (line) => { expect(otherWay(line)).toBe(line); });
  it("is the same line the second time", () => { for (const [said] of TURNED) { const once = otherWay(spelled(said)); expect(otherWay(once)).toBe(once); } });
  it("leaves a list and a long line as he wrote them", () => { expect(otherWay("paid 42 for gas, log it\nbuy milk")).toBe("paid 42 for gas, log it\nbuy milk"); const long = `${"we talked about the camp and the field. ".repeat(12)}log it`; expect(otherWay(long)).toBe(long); });
});

// WHICH ONE, SAID LAST, AND A TIMER BY ANOTHER NAME (2 January 2027).
describe("where it is and then which one", () => {
  it.each([["practice is at the other gym on monday", "practice monday is at the other gym"], ["dinner will be at Gino's tomorrow", "dinner tomorrow will be at Gino's"], ["team practice is in the big gym thursday.", "team practice thursday is in the big gym"]])("%s", (said, want) => { expect(otherWay(said)).toBe(want); });
  it.each(["practice is at 7 tomorrow", "practice is at seven tomorrow", "practice is in the morning monday", "we are at the gym monday", "who is in charge monday", "the plumber is in town friday", "practice monday is at the other gym", "practice is at the gym on monday and tuesday"])("leaves alone: %s", (line) => { expect(otherWay(line)).toBe(line); });
});
describe("a timer by another name", () => {
  it.each([["ping me in 15 minutes", "set a timer for 15 minutes"], ["timer 20 minutes", "set a timer for 20 minutes"], ["wake me up in 30 minutes", "set a timer for 30 minutes"], ["timer for 15 minutes for the pasta", "remind me in 15 minutes about the pasta"]])("%s", (said, want) => { expect(otherWay(said)).toBe(want); });
  it.each(["set a timer for 10 minutes", "remind me in 20 minutes to leave", "wake me up at 6", "remind me when Kim gets here"])("leaves alone: %s", (line) => { expect(otherWay(line)).toBe(line); });
});

// WHAT IT WAITS ON, SAID FIRST (2 January 2027). "If Kim cancels remind me to call Jesse" was cut in two: the call on his list, and the one thing it waits on held.
describe("what it waits on, said first", () => {
  it.each([["if Kim cancels remind me to call Jesse", "remind me to call Jesse if Kim cancels"], ["if practice gets cancelled text Marco", "text Marco if practice gets cancelled"], ["when Kim gets here give her the roster", "give Kim the roster when she gets here"],
    ["once the check comes in pay the power bill", "pay the power bill once the check comes in"], ["if I don't hear from Marco by friday call him", "call Marco if I don't hear from him by friday"], ["when the package comes in, sign for it", "sign for the package when it comes in"],
    ["if the parents ask for the schedule send it to them", "send the schedule to the parents if they ask for it"], ["the next time I see Kim give her the roster", "give Kim the roster the next time I see her"], ["if I'm late tell Kim", "tell Kim if I'm late"],
    ["when I get home remind me to take out the trash", "remind me to take out the trash when I get home"], ["if Kim cancels can you call Jesse", "call Jesse if Kim cancels"], ["once the kids get picked up text Kim", "text Kim once the kids get picked up"]])("%s", (said, want) => { expect(otherWay(said)).toBe(want); });
  it.each(["if it rains tomorrow move practice to tuesday", "if it works send it", "when I was a kid we played every day", "if Kim cancels can you call Jesse?", "once again", "when is practice", "if the parents ask for the schedule", "if Kim cancels and Marco is out", "when practice", "if anyone calls"])("leaves alone: %s", (line) => { expect(otherWay(line)).toBe(line); });
});

// WHERE IT IS SAYS WHAT IT IS (2 January 2027). "Take Kim Lee Out of My Contacts" was a new task with the AI off, and "delete buy milk from my tasks" asked which tasks.
describe("taken from where it is", () => {
  it.each([["delete Kim Lee from my contacts", "delete the contact Kim Lee"], ["take Kim out of my address book", "delete the contact Kim"], ["get rid of Kim Lee's contact", "delete the contact Kim Lee"], ["remove marco as a contact", "delete the contact marco"],
    ["delete Kim's contact info", "delete the contact Kim"], ["delete buy milk from my tasks", "delete the task buy milk"], ["remove call the plumber from my to do list", "delete the task call the plumber"], ["strike buy milk from my list", "delete the task buy milk"],
    ["delete the dentist from my calendar", "delete the event dentist"], ["get rid of team practice on my calendar", "delete the event team practice"], ["take camp ideas out of my notes", "delete the note camp ideas"], ["remove Netflix from my bills", "delete the bill Netflix"],
    ["delete the done ones from my list", "delete my done tasks"], ["remove all the late stuff from my list", "delete my late tasks"], ["delete Friday from my calendar", "take Friday off my calendar"]])("%s", (said, want) => { expect(otherWay(said)).toBe(want); });
  it.each(["take it off my list", "remove that from my calendar", "take the second one off my list", "delete Kim's number", "remove me from the list", "take the roast out of the freezer", "remove the staples from the wall", "take Kim off the roster", "take the tip off the bill",
    "take milk off my list", "take the dinner with Marco off my calendar", "remove everything from my list", "take notes in my calendar", "get milk from my list", "remove duplicates from my contacts", "delete the last line from my notes", "take Kim off the project"])("leaves alone: %s", (line) => { expect(otherWay(line)).toBe(line); });
});

// NAMING WHAT WAS JUST MADE (2 January 2027). "Buy tape", then "call it Tape Run", made a second task: "call" is what he does to the plumber.
describe("what it is to be called", () => {
  it.each([["call it Tape Run", "rename it to Tape Run"], ["let's call it Spring Plan", "rename it to Spring Plan"], ["name it Team Dinner", "rename it to Team Dinner"], ["title it Budget Lunch", "rename it to Budget Lunch"],
    ["rename it Tape Run", "rename it to Tape Run"], ["call this Spring Plan", "rename it to Spring Plan"], ["the name should be Tape Run", "rename it to Tape Run"], ["change the name to Tape Run", "rename it to Tape Run"],
    ["make it say buy grip tape", "rename it to buy grip tape"], ["call the first one Tape Run", "rename the first one to Tape Run"], ["name that one Tape Run", "rename that one to Tape Run"]])("%s", (said, want) => { expect(otherWay(said)).toBe(want); });
  it.each(["call it a day", "call it off", "call it all off Friday", "call them both back", "call it in to the pharmacy", "call that number", "call this number back tomorrow", "call that guy Sam", "label the boxes", "name that tune", "call the plumber", "call Marco", "put it down as done", "mark it as paid"])("is not that: %s", (said) => { expect(otherWay(said)).not.toMatch(/^rename/); });
});

// WHAT HE ARRANGED (2 January 2027). "Booked dinner with Kim Friday at 7" was on his calendar as Booked Dinner with Kim.
describe("what he arranged is the thing itself", () => {
  it.each([["booked dinner with Kim friday at 7", "dinner with Kim friday at 7"], ["I've scheduled the dentist for 9 monday", "the dentist for 9 monday"], ["just reserved cage 2 for 5 friday", "cage 2 for 5 friday"], ["got practice at 5 friday", "practice at 5 friday"],
    ["planned a cookout for 4 saturday", "a cookout for 4 saturday"], ["signed up for the clinic at 9 saturday", "the clinic at 9 saturday"], ["made an appointment with the dentist for 9 monday", "an appointment with the dentist for 9 monday"], ["added a lesson with Kim at 4 friday", "a lesson with Kim at 4 friday"]])("%s", (said, want) => { expect(otherWay(said)).toBe(want); });
  it.each(["booked the flight", "booked the field yesterday at 6", "booked solid from 3 to 7 friday", "scheduled it for 5 friday", "made dinner for 6 friday", "got milk at 5 friday", "planned to leave at 5 friday", "added Kim to the roster at 5 friday", "planned the budget at 5 friday",
    "booked 3 rooms friday", "did I book dinner friday at 7?"])("leaves alone: %s", (l) => { expect(otherWay(l)).toBe(l); });
});

// TIME SET ASIDE, THE GROCERIES, AND THE HOURS A PLACE KEEPS (2 January 2027, two sweeps of everyday lines). They were a task called "Set Aside for the Report", a task
// called "Add Chicken to Groceries", and an event today called "Gym Closes".
describe("what the time is for, where a thing goes, and the hours a place keeps", () => {
  it.each([["set aside 2 hours for the report tomorrow", "work on the report tomorrow for 2 hours"], ["block 2 hours tomorrow for the budget", "work on the budget tomorrow for 2 hours"], ["carve out an hour to write the proposal monday", "write the proposal monday for an hour"],
    ["add chicken to groceries", "add chicken to the grocery list"], ["put eggs in the groceries", "put eggs to the grocery list"], ["the gym closes at 9", "remember the gym closes at 9"], ["the gym opens at 6 on weekdays", "remember the gym opens at 6 on weekdays"],
    ["the gym closes at 6 on weekdays and noon on saturdays", "remember the gym closes at 6 on weekdays and noon on saturdays"]])("%s", (l, to) => { expect(otherWay(l)).toBe(to); });
  it.each(["set aside an hour for Kim tomorrow", "carve out an hour for lunch tomorrow", "set aside 200 for the van", "block the sender", "set aside 2 hours every friday for the report", "add 42 to groceries", "add $20 to groceries", "add groceries to the list",
    "the gym closes at 9 tonight", "the gym closes at noon friday", "registration closes at 5", "the deal closes at 5", "practice opens at 6", "when does the gym close at 9?", "tell Kim the gym closes at 9"])("leaves alone: %s", (l) => { expect(otherWay(l)).toBe(l); });
});
