import { describe, expect, it } from "vitest";
import { sureTask } from "./deterministic";
import { remindMe, ringThe } from "./remindWords";

const NEW: [string, string | null][] = [
  ["set a reminder for 9pm to call mom", "remind me at 9pm to call mom"],
  ["set me a reminder for tomorrow at 9 to call mom", "remind me tomorrow at 9 to call mom"],
  ["create a reminder at 9pm to call mom", "remind me at 9pm to call mom"],
  ["Can you make a reminder for 9pm to call mom?", "remind me at 9pm to call mom"],
  ["add a call mom reminder for 9pm", "remind me at 9pm to call mom"],
  ["i need a reminder at 9pm to call mom", "remind me at 9pm to call mom"],
  ["put a reminder in for 9pm to call mom", "remind me at 9pm to call mom"],
  ["new reminder call mom at 9pm", "remind me to call mom at 9pm"],
  ["reminder at 9pm to call mom", "remind me at 9pm to call mom"],
  ["reminder: call mom 9pm", "remind me to call mom 9pm"],
  ["reminder to call mom at 9pm", "remind me to call mom at 9pm"],
  ["schedule a reminder for 9pm to call mom", "remind me at 9pm to call mom"],
  ["can i get a reminder at 9 to call mom", "remind me at 9 to call mom"],
  ["give me a reminder at 9 to call mom", "remind me at 9 to call mom"],
  ["send me a reminder friday at noon about the roster", "remind me friday at noon about the roster"],
  ["set a daily reminder at 8am to take my vitamins", "remind me every day at 8am to take my vitamins"],
  ["set a recurring reminder at 8am to take my vitamins", "remind me every day at 8am to take my vitamins"],
  ["set a reminder every day at 8am to take my vitamins", "remind me every day at 8am to take my vitamins"],
  ["set a weekly reminder on mondays at 9 to send the roster", "remind me on mondays at 9 to send the roster"],
  ["set a weekly reminder on monday at 9 to send the roster", "remind me every monday at 9 to send the roster"],
  ["add a reminder for monday to send the roster", "remind me monday to send the roster"],
  ["set a reminder in 20 minutes to check the oven", "remind me in 20 minutes to check the oven"],
  ["set a reminder for the dentist tomorrow at 2", "remind me about the dentist tomorrow at 2"],
  ["set a reminder for practice", "remind me about practice"],
  ["add a reminder to the dentist appointment", "remind me about the dentist appointment"],
  ["set a reminder 30 minutes before practice", "remind me 30 minutes before practice"],
  ["set a reminder for an hour before the dentist", "remind me an hour before the dentist"],
  ["set a reminder an hour before", "remind me an hour before it"],
  ["add a 30 minute reminder for dinner with Marco", "remind me 30 minutes before dinner with Marco"],
  ["set a 1-hour reminder for the dentist", "remind me 1 hour before the dentist"],
  ["set an hour reminder for the dentist", "remind me an hour before the dentist"],
  ["set a reminder for tomorrow morning to call mom", "remind me tomorrow morning to call mom"],
  ["set a dentist reminder for tomorrow at 9", "remind me tomorrow at 9 about dentist"],
  ["set a reminder about the roster for monday at 9", "remind me about the roster for monday at 9"],
  ["set an alarm for 6am to feed the dog", "remind me at 6am to feed the dog"],
  ["add a reminder to my phone for 9pm to call mom", "remind me at 9pm to call mom"],
  ["set a reminder for 9pm to call mom and a reminder for 10 to take out the trash", "remind me at 9pm to call mom and remind me at 10 to take out the trash"],
  ["add a call mom reminder for 9pm and another reminder tomorrow at 9 to pay rent", "remind me at 9pm to call mom and remind me tomorrow at 9 to pay rent"],
  ["remind me at 9 to call mom and set a reminder for 10 to lock up", "remind me at 9 to call mom and remind me at 10 to lock up"],
  // The day in what it is about stays with it, and the hour he said goes after.
  ["set a reminder for 9pm about friday's practice", "remind me at 9pm about friday's practice"],
  ["give me a reminder of what I said about Kim", "remind me what I said about Kim"],
  // The two dots of a clock are not where what it is about begins: 6:30 was cut into "6" and a thing called "30".
  ["set a reminder for 6:30 to call mom", "remind me at 6:30 to call mom"],
  ["set a reminder for 6:30pm: call mom", "remind me at 6:30pm to call mom"],
  ["set a reminder for tomorrow at 10:15 about the van", "remind me tomorrow at 10:15 about the van"],
  ["add a reminder at 7:45 tonight: pay the ref", "remind me at 7:45 tonight to pay the ref"],
  ["set a reminder for 6:30", null],
  ["set an alarm for 6:30", null],
  ["set an alarm for 6:30am tomorrow", null],
  // "A reminder email to the parents" is an email.
  ["make a reminder email to the parents", null],
  ["create a reminder text for the parents about friday", null],
  // Only when, or nothing at all: what it is about is asked, as it was.
  ...["set a reminder", "add a reminder", "set a reminder for friday", "set a reminder for 9pm", "set an alarm for 6am"].map((l): [string, null] => [l, null]),
  // About one he has, or about no reminder at all.
  ...["set the call mom reminder for 9pm", "turn off my reminders", "show me my reminders", "what reminders do i have", "reminder: practice is at 5 tomorrow", "send Kim a reminder about practice", "make a reminder list for camp", "buy reminder cards", "remind me to call mom at 9pm",
    "delete the vitamins reminder", "did i set a reminder for the dentist?", "i got a reminder from the dentist", "the dentist sent a reminder for tomorrow at 9"].map((l): [string, null] => [l, null]),
];
const HAS: [string, string | null][] = [
  ...["set the call mom reminder for 9pm", "set my call mom reminder to 9pm", "put the call mom reminder at 9pm", "set the reminder to call mom for 9pm", "have the call mom reminder go off at 9pm", "make the call mom reminder go off at 9pm", "reset the call mom reminder for 9pm", "i want the call mom reminder at 9pm",
    "the call mom reminder should be at 9pm", "the call mom reminder needs to go off at 9pm", "give the call mom reminder a time, 9pm", "give the call mom reminder a time of 9pm", "turn the call mom reminder back on at 9pm", "change the time on the call mom reminder to 9pm", "can you set the call mom reminder for 9pm please",
    "remind me to call mom at 9pm instead", "move the reminder to call mom to 9pm"].map((l): [string, string] => [l, "move the call mom reminder to 9pm"]),
  ["set the call mom reminder for tomorrow at 9", "move the call mom reminder to tomorrow at 9"],
  ["set the call mom reminder again for tomorrow", "move the call mom reminder to tomorrow"],
  ["redo the call mom reminder tomorrow at 9", "move the call mom reminder to tomorrow at 9"],
  ["set the reminder about the umpires for friday", "move the umpires reminder to friday"],
  ["set the vitamins reminder for every day at 8am", "move the vitamins reminder to every day at 8am"],
  ["remind me about the dentist tomorrow at 2 instead", "move the dentist reminder to tomorrow at 2"],
  ["set the call mom reminder for 9 and the pay the ref reminder for 8", "move the call mom reminder to 9 and move the pay the ref reminder to 8"],
  ["set the call mom reminder for 9 and the pay the ref one for 8", "move the call mom reminder to 9 and move the pay the ref reminder to 8"],
  ["move my call mom reminder to 8 and the dentist one to 9", "move the call mom reminder to 8 and move the dentist reminder to 9"],
  ["turn the plants reminder back on", "turn on the plants reminder"],
  ["turn my plants reminder off", "turn off the plants reminder"],
  ["reset the call mom reminder", "move the call mom reminder"],
  ["set the reminder for 9pm", "set that reminder for 9pm"],
  ["move that reminder to tomorrow at 9", "set that reminder for tomorrow at 9"],
  ["give the reminder a time, 9pm", "set that reminder for 9pm"],
  ["set the reminder for an hour before", "remind me an hour before it"],
  ...["set a call mom reminder for 9pm", "remind me to call mom at 9pm", "set the table at 6", "put the reminder cards in the car at 9", "the dentist reminder came at 9", "delete the vitamins reminder", "what is the call mom reminder for", "set the call mom reminder for later"].map((l): [string, null] => [l, null]),
];

describe("a reminder, however it is asked for", () => {
  it.each(NEW)("%s", (line, plain) => { expect(remindMe(line, sureTask)).toBe(plain); });
});
describe("one he has, changed by its name", () => {
  it.each(HAS)("%s", (line, plain) => { expect(ringThe(line)).toBe(plain); });
});
