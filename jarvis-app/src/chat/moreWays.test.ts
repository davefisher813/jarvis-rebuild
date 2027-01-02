// THE SAME THING SAID ANOTHER WAY (plainWords.ts, all of its steps in order). Every line on the first list was read wrong, or held for no reason, before 28 December
// 2026: they are of the shapes that lines written by somebody who had never seen the app came in, with other names and other things in them. What stands beside each
// is what the readers are given. The second list has the same words in it and means something else, so it goes through as he said it.
import { describe, expect, it } from "vitest";
import { plainWords } from "./plainWords";

const TODAY = "2026-12-26", NAMES = ["Marco Diaz", "Kim Lee", "Josh Rudd", "Eli", "Wyatt"];
const plain = (l: string) => plainWords(l, TODAY, NAMES);

describe("one of the ways he says it", () => {
  it.each([
    ["Eli can't make Friday, so put him Saturday at 1.", "move Eli Friday to Saturday at 1"], ["arjun only doing 30 min today", "make arjun today 30 min long"],
    ["groceries in January, what's the total", "how much did I spend on groceries in January"], ["140 at Batter's Box", "spent 140 at Batter's Box"], ["Greg Sandoval venmoed me the 340", "Greg Sandoval paid me $340"],
    ["This new dad wants to meet up Monday afternoon, do I got anything then?", "what do I have Monday afternoon?"],
    ["stuff I gotta do, ice melt, batteries, sign Theo up for soccer", "things to do: ice melt, batteries, sign Theo up for soccer"], ["45 on pizza", "spent 45 on pizza"],
    ["I told Wyatt I'd give him half an hour Saturday, 12:15", "session with Wyatt Saturday at 12:15 for 30 minutes"], ["Clinic runs til 1 now not noon", "clinic ends at 1"],
    ["give Eli an extra half hour on Friday", "extend Eli Friday by 30 minutes"], ["flip today, arjun at 4 jaylen at 5", "move arjun to 4 today and move jaylen to 5 today"], ["L screen's ordered", "I ordered the l screen"],
    ["change the tires one to say 4 new tires for the truck", "the tires one should say 4 new tires for the truck"], ["cancel dinner Sunday, Tessa's sick", "cancel dinner Sunday"],
    ["turn off the shoulder reminder I'm done with PT", "turn off the shoulder reminder"], ["we're not doing Sunday practices this spring, period", "we're not doing Sunday practices this spring"],
    ["So me and Tessa talked and we're not doing Sundays", "we're not doing Sundays"], ["Just the number, how much is still on my list?", "how much is still on my list?"],
    ["Coach called and said practice is at 7", "coach said practice is at 7"], ["What I do know is Ron needs the certificate", "Ron needs the certificate"],
    ["okay two things, move Eli to 4:30 and text his dad", "move Eli to 4:30 and text his dad"], ["dinner with nora next saturday 7 giannis", "dinner with nora next saturday at 7 at giannis"],
    ["Wyatt Saturday 1230 and Caleb at 5", "Wyatt Saturday at 12:30 and Caleb at 5"],
    ["first of every month I gotta pay the Barn so bug me about that at 9 in the morning", "remind me first of every month at 9 in the morning to pay the Barn"], ["practice has to be at 5", "practice is at 5"],
    ["the game's gotta be at 7 pm tomorrow", "the game is at 7 pm tomorrow"], ["the haircut's gotta be done by Monday", "get the haircut done by Monday"],
    ["no wait don't cancel it just move it to the 14th", "move it to the 14th"], ["don't call Karen, text her that practice is at 7", "text Karen that practice is at 7"],
    ["meds reminder weekdays only", "move the meds reminder to weekdays"], ["reminder 10pm lock the shed", "remind me at 10pm to lock the shed"], ["move Eli to for thirty Friday", "move Eli to 4:30 Friday"],
    ["What have I what have I paid the Barn since like December", "what have I paid the Barn since December"], ["it's at 3, not 2", "it's at 3"], ["need bases", "get bases"], ["need to call Kim", "I need to call Kim"],
    ["do laundry call mom", "do laundry, call mom"], ["got the monthly report done today", "got the monthly report done"], ["got the report finished finally", "got the report done"],
    ["decided we're going with Nike", "we decided that we're going with Nike"], ["decided to go with Nike", "we decided to go with Nike"], ["decided we cap the roster at 12", "we decided that we cap the roster at 12"],
    ["I'm waiting on the print shop for the banner they said Wednesday", "I'm waiting on the print shop for the banner by Wednesday"],
    ["I'm still waiting on Kim for the key, she said it would be ready Friday", "I'm still waiting on Kim for the key by Friday"], ["quick ones, gas was 51 and buy eggs", "gas was 51 and buy eggs"],
    ["quick ones gas was fifty one and remind me at nine to lock the shed", "gas was 51, and remind me at 9 to lock the shed"],
    ["call the plumber should say get a new plumber, the old one's useless", "call the plumber should say get a new plumber"], ["dinner sat 1230 w Kim", "dinner Saturday at 12:30 with Kim"],
    ["get a haircut's gotta be done by Monday", "get a haircut by Monday"], ["the roster has to be done by Friday", "get the roster done by Friday"], ["the roster's gotta be done by Friday", "get the roster done by Friday"],
    ["quick question what's due Friday", "what's due Friday"],
    ["remind me friday 7:30am bring extra tees", "remind me friday 7:30am to bring extra tees"], ["remind me sat 9am pick up cones", "remind me Saturday 9am to pick up cones"], ["remind me at 7:30 bring the tees", "remind me at 7:30 to bring the tees"],
    ["remind me friday 8am practice is cancelled", "remind me friday 8am that practice is cancelled"], ["I need to what was it oh yeah get new batteries", "I need to get new batteries"], ["get a notary this week if possible", "get a notary this week"],
    ["last thing I bought", "what was the last thing I bought"], ["my last purchase", "what was my last purchase"], ["last time I talked to Kim", "when was the last time I talked to Kim"], ["how's my week looking", "what's on this week"], ["how's my weekend looking", "what's on this weekend"],
    ["9 o'clock the bank needs a call so give me a nudge", "remind me at 9:00 to call the bank"], ["Summer clinic in July that's an idea I just had so keep that somewhere", "idea: summer clinic in July"],
    ["sitting here thinking what if we did a camp in August hold onto that for me", "idea: a camp in August"], ["the electric bill's gotta get paid Friday", "electric bill due Friday"],
    ["something came up so I'm gonna need you to cancel whatever I have going on Friday", "cancel everything Friday"],
    ["I'm back to lifting Monday Wednesday Friday six to seven in the morning at the Y every week so get that on there", "lifting every Monday, Wednesday and Friday 6 to 7 in the morning at the Y"], ["I'm back to running every Tuesday at 6", "running every Tuesday at 6"],
    ["send Kim the invoice, that's my top priority", "add a high priority task to send Kim the invoice"], ["I gotta call the tent people this week like that is the number one thing", "add a high priority task to call the tent people this week"],
    ["top priority: call Josh", "add a high priority task to call Josh"], ["number one thing this week, I gotta finish the lineup", "add a high priority task to finish the lineup this week"], ["my top priority today is to finish the lineup", "add a high priority task to finish the lineup today"],
    ["the board meeting got bumped a week same time same place", "move the board meeting one week later"], ["practice got pushed back two days", "move practice two days later"], ["move it to Friday same time", "move it to Friday"],
    ["throw on there somewhere find out who fixes the scoreboard", "add find out who fixes the scoreboard to my list"], ["throw buy tape on my list somewhere", "add buy tape to my list"], ["put find out who fixes the scoreboard on there", "add find out who fixes the scoreboard to my list"],
    ["put lunch with Kim on there Friday at noon", "add lunch with Kim Friday at noon"], ["put call Josh on there for Friday", "i need to call Josh Friday"],
    ["4pm reminder, grab the tees from the shed", "remind me at 4pm to grab the tees from the shed"], ["noon reminder: eat", "remind me at noon about eat"], ["the 4pm reminder needs to be 5pm", "move the 4pm reminder to 5pm"],
    ["New note. Bunt defense. First and third crash, second covers first.", "new note called Bunt defense: First and third crash, second covers first."],
    ["I feel like shit clear my afternoon", "clear my afternoon"], ["I'm sick, cancel practice today", "cancel practice today"], ["wasn't there something I was supposed to do for Memorial Day", "what do I have to do for Memorial Day?"],
    ["actually make that every day", "make it every day"], ["is practice still on Thursday or did I already call that off", "is practice still on Thursday"], ["Kim's husband's name is Curtis I blank on it every time so hang on to that for me", "Kim's husband's name is Curtis"],
    ["I signed up for that swing video app so it's twelve ninety nine a month starting today", "add swing video app subscription $12.99 a month"], ["I signed up for the swing video app, it's $12.99 a month", "add swing video app subscription $12.99 a month"],
    ["I pay $12.99 a month for Spotify", "add Spotify subscription $12.99 a month"], ["do I have anything the weekend of the twenty third cause my buddy wants to go skiing", "do I have anything the weekend of the 23rd"],
    ["remind me like eight at night to ice my knee", "remind me at 8 at night to ice my knee"], ["I'm off Monday Tuesday Wednesday", "I'm off Monday, Tuesday and Wednesday"],
    ["Albany got bumped a week, it's March 6th now", "move Albany to March 6th"], ["the clinic was pushed back, it is the 20th now", "move the clinic to the 20th"], ["practice got moved, it's Thursday now", "move practice to Thursday"],
    ["hitters group mon wed fri 4 to 530 next week only", "hitters group next week Monday, Wednesday and Friday 4 to 5:30"], ["lunch with Kim Friday at noon next week", "lunch with Kim next week Friday at noon"],
    ["I decided that lessons are 80 now, and text Kim that", "I decided that lessons are 80. text Kim that I decided that lessons are 80"], ["I'm running late, text Kim that", "text Kim that I'm running late"],
    ["the raffle's on the 9th", "the raffle is on the 9th"], ["team fundraiser's on the 28th", "team fundraiser is on the 28th"], ["the raffle's friday", "the raffle is friday"],
  ] as const)("%s", (said, is) => { expect(plain(said)).toBe(is); });
});

describe("the same words, and nothing to put another way", () => {
  it.each([
    "dinner with nora next saturday 7 people", "Skip the Maddie pickup reminder tomorrow", "practice at the barn tomorrow not the rec center", "I need a break", "the sale ends at 5", "school gets out at 3", "Marco's paid",
    "what do you call it when a pitcher steps off", "dinner is at 7 on Friday, not 6", "Karen called, she can't make it", "Well check on Thursday", "who should I call to fix the sink", "what's the total", "ran 3.25",
    "practice 5.30", "Milk 4.29", "he said he'd do it by Friday", "I booked the hotel", "we're good", "how much on gas", "add milk and gas was 41", "add milk and lunch was 12", "I got nothing done today", "got a haircut today",
    "what did we decide about uniforms", "I'm waiting on Kim for a key", "they said Wednesday works", "buy a 60 w bulb", "no more Wednesdays",
    "last thing I bought was a glove", "last night I went to dinner with Kim", "last time I saw Kim she said yes", "last practice before the tournament", "the kid's Friday lesson moved to 6", "call the vet tomorrow at 9, pick up milk", "is it possible to move practice",
    "I'm back at the office", "I'm back to normal", "is Kim back at work Monday", "call Kim is my top priority", "what's my top priority", "my top priority is the roster", "the biggest thing is Friday's game", "it was the top story",
    "the kids got bumped up a grade", "the same time next week works", "we got moved to field 4", "put your finger on it", "throw me an idea for the camp", "new note", "new note for Kim", "the 4pm lesson is Eli", "the 4pm reminder didn't go off", "4pm lesson, Eli",
    "I feel like pizza tonight", "I'm sick of this app", "wasn't there a game on Friday", "is it still on", "I pay Josh $40 an hour", "I pay the ref $50 a month for the field", "rent is $900 a month", "I signed up for the 5k", "I signed Theo up for soccer, it's $80",
    "practice got moved Thursday", "practice was moved", "practice every Friday at 5 starting next week", "call the league about next week",
    "something like eight kids", "the second week of January", "practice Monday or Wednesday", "clear the table", "call it a day", "make every day count", "I want embroidered hats, who does that around here", "I need to know what time practice is",
    "ask Kim what it was called", "mark my old reminders done", "mark all my reminders done", "check these tasks done",
  ])("%s", (l) => { expect(plain(l).toLowerCase()).toBe(l.toLowerCase()); });
});
