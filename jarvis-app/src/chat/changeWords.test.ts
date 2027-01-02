import { describe, expect, it } from "vitest";
import { readRecordEdit } from "./changeWords";

// Labelled by what a person means (Dave, 26 December 2026: "meanings tested not phrases"). `act | query | the rest`, or "-" for a line that
// changes nothing he has.
const say = (line: string): string => {
  const e = readRecordEdit(line);
  if (!e) return "-";
  // Whose it is never says which one it is.
  const bare = (q: string) => q.replace(/^(?:the|my)\s+(?!first|last)/i, "");
  const rest = "when" in e ? e.when ?? "none" : "to" in e ? e.to ?? "none" : "add" in e ? e.add : "mins" in e ? String(e.mins) : "on" in e ? (e.on ? "on" : "off") : "";
  return [e.act, e.bulk ?? bare(e.query), rest].filter(Boolean).join(" | ");
};
const LINES: [string, string][] = [
  // finished
  ["mark the report done", "done | the report"], ["mark the first two done", "done | the first two"], ["mark call the plumber as complete", "done | call the plumber"],
  ["mark done call the plumber", "done | call the plumber"], ["check off call the plumber", "done | call the plumber"], ["check the plumber off my list", "done | the plumber"],
  ["cross the plumber off my list", "done | the plumber"], ["cross off milk", "done | milk"], ["tick off the vet", "done | the vet"], ["done with buy milk", "done | buy milk"],
  ["I'm done with the report", "done | the report"], ["im done with the report", "done | the report"], ["I finished the monthly report", "done | the monthly report"],
  ["i did the laundry", "done | the laundry"], ["I already did the laundry", "done | the laundry"], ["the plumber thing is done", "done | the plumber thing"],
  ["the report's done", "done | the report"], ["the monthly report is finished", "done | the monthly report"], ["finished the report", "done | the report"],
  ["got the report done", "done | the report"], ["I called the plumber", "done | call the plumber"], ["just bought milk", "done | buy milk"],
  ["already emailed Josh about Friday", "done | email Josh about Friday"], ["I took my vitamins", "done | take my vitamins"], ["took out the trash", "done | take out the trash"],
  ["I paid the electric", "done | pay the electric"], ["done", "done | it"], ["did it", "done | it"], ["that's done", "done | that"], ["it's done", "done | it"], ["both are done", "done | both"],
  ["finish the deck", "done | the deck"], ["complete the visa form", "done | the visa form"], ["can you mark the plumber task as done please", "done | the plumber"],
  // not finished
  ["uncheck the report", "reopen | the report"], ["reopen the plumber task", "reopen | the plumber"], ["mark the report not done", "reopen | the report"], ["mark the report as not done", "reopen | the report"],
  ["the report isn't done yet", "reopen | the report"], ["the report is not done", "reopen | the report"], ["I didn't finish the report", "reopen | the report"], ["i never did the laundry", "reopen | the laundry"],
  // off the list
  ["take milk off my list", "delete | milk"], ["remove the plumber from my tasks", "delete | the plumber"], ["take call the plumber off the to-do list", "delete | call the plumber"],
  ["I don't need to call the plumber anymore", "delete | call the plumber"], ["forget the plumber task", "delete | plumber"],
  // reminders
  ["stop reminding me to take creatine", "pause | take creatine | off"], ["pause the creatine reminder", "pause | creatine | off"], ["turn off my vitamins reminder", "pause | vitamins | off"],
  ["turn the creatine reminder back on", "-"], ["turn on the creatine reminder", "pause | creatine | on"], ["resume the creatine reminder", "pause | creatine | on"],
  ["snooze the vitamins for an hour", "snooze | the vitamins | an hour"], ["snooze it", "snooze | it | half an hour"], ["snooze that until 5", "snooze | that | 5"], ["remind me again in an hour", "snooze | it | an hour"],
  // before an event
  ["remind me an hour before practice", "alert | practice | 60"], ["remind me 30 minutes before dinner with Marco", "alert | dinner with Marco | 30"],
  ["remind me about practice 30 minutes before", "alert | practice | 30"], ["give me a heads up half an hour before the game", "alert | the game | 30"], ["alert me a day before the flight", "alert | the flight | 1440"],
  // how much it matters
  ["make the report high priority", "priority | the report | high"], ["mark the plumber as urgent", "priority | the plumber | high"], ["the report is urgent", "priority | the report | high"],
  ["make buy milk low priority", "priority | buy milk | low"], ["prioritize the report", "priority | the report | high"], ["the report is my number one priority", "priority | the report | high"],
  ["take the priority off the report", "priority | the report | none"], ["make it high priority", "priority | it | high"],
  // the day
  ["get the report done by friday", "due | the report | friday"], ["get my taxes finished by the 15th", "due | my taxes | the 15th"], ["get the report done", "-"],
  ["make the report due friday", "due | the report | friday"], ["the report is due friday", "due | the report | friday"], ["set the due date of the report to monday", "due | the report | monday"],
  ["take the date off the report", "due | the report | none"], ["remove the due date from the plumber task", "due | the plumber | none"], ["push everything today to tomorrow", "due | today | tomorrow"],
  ["push everything due today to tomorrow", "due | today | tomorrow"], ["move my late tasks to Monday", "due | late | Monday"], ["move all my tasks for today to tomorrow", "due | today | tomorrow"],
  ["move today's tasks to tomorrow", "due | today | tomorrow"], ["push the rest to tomorrow", "due | rest | tomorrow"], ["move all my tasks to Friday", "due | all | Friday"],
  // where and how long
  ["set the location of practice to the gym", "place | practice | gym"], ["the address for dinner is 12 Main St", "place | dinner | 12 Main St"], ["make practice 2 hours", "length | practice | 2 hours"],
  ["make practice two hours long", "length | practice | two hours"], ["practice goes until 7", "length | practice | until 7"], ["practice ends at 7", "length | practice | until 7"], ["extend practice to 7", "length | practice | until 7"],
  ["extend practice by 30 minutes", "length | practice | +30 minutes"], ["practice is 90 minutes", "length | practice | 90 minutes"],
  // its name
  ["rename the report to the Q4 report", "rename | the report | the Q4 report"], ["change buy milk to buy oat milk", "rename | buy milk | buy oat milk"], ["change the name of practice to scrimmage", "rename | practice | scrimmage"],
  ["change the plumber task to call the electrician", "rename | the plumber | call the electrician"],
  // words added
  ["add a note to the plumber task: ask about the boiler", "note | the plumber | ask about the boiler"], ["add to camp ideas: archery", "note | camp ideas | archery"], ["add eggs to my grocery list", "note | grocery list | eggs"],
  ["add sunscreen to the packing list", "note | packing list | sunscreen"], ["add archery to the camp ideas note", "note | camp ideas | archery"],
  // the area
  ["put the report under Elite Squad", "area | the report | Elite Squad"], ["move the plumber to House", "area | the plumber | House"],
  // not done after all, said with the same words that tick it off
  ["i never bought the milk", "reopen | buy the milk"], ["wait, I didn't call the plumber yet", "reopen | call the plumber"], ["I still haven't ordered the jerseys", "reopen | order the jerseys"], ["turns out i didn't pay the electric", "reopen | pay the electric"],
  ["i never said that", "-"], ["i didn't sleep well", "-"], ["i didn't mean that", "-"], ["i haven't heard from Marco", "-"], ["we never win", "-"],
  // changes nothing he has
  ["Milk", "-"], ["buy milk", "-"], ["call the plumber", "-"], ["Marco 5pm", "-"], ["what's done", "-"], ["is the report done?", "-"], ["I need to call the bank", "-"], ["remind me to call the bank at 9", "-"],
  ["add buy stamps to my to-do list", "-"], ["lunch with Kim tomorrow", "-"], ["I paid 42", "-"], ["if the report is done, tell Josh", "-"], ["I'm done", "-"], ["we're done", "-"],
];

describe("a change to something he has, any way it is said", () => {
  it.each(LINES)("%s", (line, want) => { expect(say(line)).toBe(want.replace(/^(\w+ \| )(?:the|my) (?!first|last)/, "$1")); });
  it("says when it was told and not asked, and when it is also how a new thing is said", () => {
    expect(readRecordEdit("I called the plumber")!.stated).toBe(true);
    expect(readRecordEdit("mark the report done")!.stated).toBeUndefined();
    expect(readRecordEdit("finish the report")!.todo).toBe(true);
  });
  it("knows a reminder when he calls it one", () => {
    expect(readRecordEdit("change the vitamins reminder to say take fish oil")).toMatchObject({ act: "rename", query: "vitamins", of: "reminder", to: "take fish oil" });
  });
});
