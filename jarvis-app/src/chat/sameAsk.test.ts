// One question, however he puts it (records/sameAsk.ts): "Test meanings, not just these phrases: ten wordings of the same question, one answer." Each group is
// one thing he asks for, and every way of asking it has to come out as the one the answers know. The lists after it are what the table must not take: a thing
// to do, and a question about something else.
import { describe, expect, it } from "vitest";
import { readQuestion } from "./records/question";
import { sameAsk, toldAlready, WRONG } from "./records/sameAsk";
import { spelled } from "./spelled";

const asks = (line: string) => { const q = readQuestion(spelled(line)).q; return sameAsk(q) ?? q; };
const GROUPS: readonly (readonly [string, readonly string[]])[] = [
  ["am i free thursday afternoon", ["am I clear Thursday afternoon", "Thursday afternoon am i available", "am i in the clear Thursday afternoon"]],
  ["am i free thursday in the afternoon", ["can I fit something in Thursday in the afternoon", "could I squeeze a lesson in Thursday in the afternoon"]],
  ["what is left today", ["anything else I gotta do before I call it a day", "is there anything left to do before I go to bed", "anything I need to do before i clock out"]],
  ["what day is it", ["what date are we on", "whats the date today", "remind me what day of the week it is", "today is what day", "what day of the month is it"]],
  ["how do you not know the date", ["thats the wrong date", "you have the date wrong", "how do you not know what today is"]],
  ["what is left today", ["anything else today or am i done", "am i done for the day", "whats left to go today", "is that it for today", "what do i have left", "what's the rest of my day look like"]],
  ["how long till my next thing", ["how long do i have before i gotta be somewhere", "when do i have to be somewhere", "how many minutes until my next event", "time till next event"]],
  ["first thing tomorrow", ["what do i start with tomorrow", "when does tomorrow kick off", "whats my first thing tomorrow", "earliest thing tomorrow", "what time do i get going tomorrow"]],
  ["what does tomorrow look like", ["tomorrows sched pls", "whats on deck tmrw", "run me through tomorrow", "my schedule for tomorrow", "how's tomorrow looking"]],
  ["how much did i spend on food this month", ["what am i at for food this month", "food spending this month", "food this month", "total food spending this month", "how much money went to food this month", "whats my food total this month"]],
  ["how much did i spend last month", ["total spending last month", "last months spending", "add up what i spent last month"]],
  // The week he asked about is part of the question. "What do I owe this week" is people first (commitments.ts), and is left as he asked it.
  ["what bills are due this week", ["what needs to get paid this week", "what bills need to be paid this week", "whats coming out of my account this week"]], ["what bills are due this month", ["what do I owe this month"]], ["what bills are due next week", ["what payments are going out next week", "what has to get paid next week"]],
  ["who am i waiting on this week", ["who still owes me an answer this week", "whos leaving me hanging this week"]],
  ["who am i waiting on", ["who still hasnt gotten back to me", "who am i still waiting to hear from", "who owes me an answer", "who hasnt replied to me yet", "whos leaving me hanging"]],
  ["did anyone answer me about january", ["anybody get back to me about january", "any word on january", "heard anything about january", "did i ever hear back about january"]],
  ["what did i decide about the logo", ["logo decision what was it", "which way did we go on the logo", "what was the final call on the logo", "whats my verdict on the logo", "where did we land on the logo"]],
  ["when did i last talk to marco", ["when was the last time i talked to marco", "how long has it been since i spoke to marco", "when did i last speak to marco", "me and marco, when did we last talk"]],
  ["what bills are coming up", ["anything i need to pay soon", "upcoming bills", "whats coming out of my account soon", "what needs to get paid", "what do i owe soon", "bills due soon"]],
  ["am i sleeping enough", ["do you think i sleep enough", "how have i been sleeping", "have i been getting enough sleep"]],
  ["what am i forgetting", ["there's something i'm forgetting, tell me what it is", "what am i spacing on", "did i forget anything", "whats slipping through the cracks", "what am i letting slide", "is there anything im missing"]],
  ["what is my number one priority right now", ["whats my #1 right now", "what is my number 1 today", "if I could only knock out one thing today what should it be", "right now what's the most important thing i got", "whats the one thing i need to be on right now", "if i can only do one thing right now what should it be", "what should i do first", "whats my main thing today", "what matters most right now", "where should i start"]],
  ["is practice still on", ["is practice still happening", "is my practice still a go", "is our practice still going on or not"]],
  ["what do i have to do for memorial day", ["anything on my list for memorial day", "is there anything on my list for memorial day"]],
  ["what is my first free saturday", ["what's the next Saturday I've got with absolutely nothing on it", "when's my next free saturday", "what's my next open saturday"]],
  ["what did andre say about saturday", ["what exactly did Andre say about Saturday", "what did andre say exactly about saturday", "what were Andre's exact words about Saturday"]], ["did andre answer", ["what exactly did Andre say"]],
  ["what is the score of the game", ["what's the score at", "whats the score looking like", "game score", "score of the game rn?", "final score"]],
];
const NOT_THESE: readonly string[] = ["what exactly did I say about Saturday", "what exactly is the plan", "what were my exact words", "is it still on", "is he still on the team", "anything on my list for today", "what's on this Saturday", "a free Saturday would be nice", "who owes me something this week", "what do I owe this week", "am I clear on the plan", "the number one seed plays Friday", "give me a feel for the ball", "anything else", "before I go home call Kim", "call marco tomorrow", "pay the electric bill Friday", "first day of camp Monday", "credit score", "groceries this week", "food for the party Friday", "stop food spending this month", "what is the call with kim about", "what did i eat yesterday", "who is coaching tomorrow", "the last call was at 5", "what is my wifi password", "is that it", "time to go", "what bills did i pay last week"];

describe("one question, however he puts it", () => {
  it.each(GROUPS.flatMap(([means, ways]) => ways.map((w) => [w, means] as const)))("%s", (said, means) => { expect(asks(said).replace(/\bthe logo\b/, "the logo")).toBe(means); });
  it("leaves the way the answers know alone", () => { for (const [means] of GROUPS) expect(sameAsk(means)).toBeNull(); });
  it.each(NOT_THESE)("does not take: %s", (line) => { expect(sameAsk(readQuestion(spelled(line)).q)).toBeNull(); });
});

describe("he has said it before, and it is not right", () => {
  it.each(["we already went over this I know I gave you this before why do I gotta keep saying it", "You should know this, I said it before", "I told you this already", "we've been over this", "bro i literally just said that", "you already have this from me", "you got this already", "i gave you this last week", "we already talked about this"])("told: %s", (line) => { expect(toldAlready(line)).toBe(true); });
  it.each(["we went over the roster with Kim", "I told you about the roster", "you got this", "you know it", "like I said", "as i said", "i told Marco already", "i told you Marco is coming", "I said yes to Kim"])("not told: %s", (line) => { expect(toldAlready(line)).toBe(false); });
  it.each(["no no hold on that's not right you messed something up there", "that's not what I told you", "I never said that", "What you just gave me isn't right", "that's not right, fix it", "thats not right", "That's wrong", "no, you have it wrong", "not what i said", "you messed that up"])("wrong: %s", (line) => { expect(WRONG.test(spelled(line))).toBe(true); });
  it.each(["that's not right for the kids", "the wrong address is on the form", "something is wrong with the van", "that's right"])("not wrong: %s", (line) => { expect(WRONG.test(line)).toBe(false); });
});
