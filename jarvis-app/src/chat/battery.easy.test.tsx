// @vitest-environment jsdom
// EVERYTHING SHOULD BE EASY, IN THE CONVERSATION (Dave, 28 December 2026: "I told you. Everything should be EASY for users."; the list is
// docs/catalog/EASY-BRAINSTORM-2026-12-28.md). Each of these is a basic thing a person does, said the way a person says it, through the real conversation
// and the real records with the AI OFF: no model reads a word here. Finish a goal in the button's own words; get back what was deleted; take a tick off;
// be told where a thing went when its name is not found; a receipt that says what it made; a card talked past that says it is not saved; a how-to
// answered with the page; one number for what is open.
//
// The clock is the bench's own fixed evening (battery.test.kit.tsx, NIGHT), read from it and never written here.
import { describe, expect, it } from "vitest";
import { asked, fresh, held, open, s, say, tap, thread, words, writes } from "./battery.test.kit";
import { allTasks, openCount, openTasks } from "../tasks/allTasks";
import { todayISO } from "../schedule/calendar";

const plain = () => open("off", { seed: { plain: true } });
const rows = () => [...document.querySelectorAll(".chat-thread .ask-row")].map(words);
const goal = async (title: string) => (await held(s.store!, "goal")).find((g) => (g.data as { title?: string }).title === title)!.data as { state?: string };
const live = async (text: string) => (await s.tasks.listTasks()).filter((t) => t.data.text.toLowerCase() === text.toLowerCase());

describe("E3 · a goal is finished in the button's own words", () => {
  it.each(["mark Read Twelve Books achieved", "Mark my Read Twelve Books goal as achieved", "Read Twelve Books is done", "I did Read Twelve Books", "I finished the Read Twelve Books goal"])("%s", async (line) => {
    await plain();
    // A goal with nothing filed under it: the one the page's button once could not finish.
    expect(await say("new goal: Read Twelve Books")).toMatch(/^New Goal: Read Twelve Books Done Undo Open Goal$/);
    fresh();
    expect(await say(line)).toMatch(/^Goal Achieved: Read Twelve Books Done Undo Open Goal$/);
    expect(writes()).toEqual(["~ goal Read Twelve Books"]);
    expect((await goal("Read Twelve Books")).state).toBe("achieved");
    await tap(/^Undo$/);
    expect((await goal("Read Twelve Books")).state).not.toBe("achieved");
    expect(asked()).toBe(0);
  }, 60000);

  it("a name that fits a task and a goal is asked about, never guessed", async () => {
    await plain();
    await say("new goal: Buy milk");
    for (const line of ["Buy milk is done", "mark buy milk achieved"]) {
      fresh();
      expect(await say(line)).toMatch(/^Which One\? Buy milk My Inbox · No Date Buy Milk Goal Something Else Not Now$/);
      expect(writes()).toEqual([]);
    }
    await tap(/^Buy Milk Goal$/);
    expect(writes()).toEqual(["~ goal Buy Milk"]);
    expect((await live("Buy milk"))[0]!.data.done).toBeFalsy();
  }, 60000);

  it("a name that fits a task only is still that task finished", async () => {
    await plain();
    expect(await say("Buy milk is done")).toMatch(/^Done: Buy milk Undo Open Task$/);
    expect(await say("mark call the plumber achieved")).toMatch(/^Done: Call the plumber Undo Open Task$/);
  }, 60000);
});

describe("E5 · getting a thing back in his own words", () => {
  const gone = async (line = "delete buy milk") => { await say(line); await tap(/^Delete (?:Task|Note|Event)$/); fresh(); };

  it.each(["Bring back buy milk", "restore buy milk", "undelete buy milk", "bring buy milk back", "I didn't mean to delete buy milk", "I deleted buy milk by accident", "get buy milk out of the trash"])("a deleted task with no date comes back: %s", async (line) => {
    await plain();
    await gone();
    expect(await live("Buy milk")).toHaveLength(0);
    expect(await say(line)).toMatch(/^Put Back: Buy milk Done Undo Open Task$/);
    // No card: putting a thing back is not on the list of what asks (ownRule.ts). The delete above asked.
    expect(writes()).toEqual(["+ task Buy milk"]);
    const back = await live("Buy milk");
    expect(back).toHaveLength(1);
    expect(back[0]!.data.due ?? null).toBeNull();
    await tap(/^Undo$/);
    expect(await live("Buy milk")).toHaveLength(0);
    // And it is still there to take back a second time.
    expect(await say("undelete buy milk")).toMatch(/^Put Back: Buy milk Done Undo Open Task$/);
    expect(asked()).toBe(0);
  }, 60000);

  it.each(["restore camp ideas", "restore the camp ideas note", "bring back camp ideas"])("a deleted note comes back: %s", async (line) => {
    await plain();
    await gone("delete the camp ideas note");
    expect((await s.notes.listNotes()).some((n) => (n.data as { title?: string }).title === "Camp ideas")).toBe(false);
    expect(await say(line)).toMatch(/^Put Back: Camp ideas Done Undo Open Note$/);
    expect((await s.notes.listNotes()).some((n) => (n.data as { title?: string }).title === "Camp ideas")).toBe(true);
    // Never a task called Restore Camp Ideas, which is what it once made.
    expect((await s.tasks.listTasks()).some((t) => /restore/i.test(t.data.text))).toBe(false);
  }, 60000);

  it("two that fit are asked about, and nothing is put back until he says which", async () => {
    await plain();
    for (let i = 0; i < 2; i++) { await say("buy stamps"); await gone("delete buy stamps"); }
    expect(await say("restore buy stamps")).toMatch(/^Which One\? Nothing Is Put Back Yet Buy Stamps Task · Deleted \w{3}, \w{3} \d+ Buy Stamps Task · Deleted \w{3}, \w{3} \d+ Something Else Not Now$/);
    expect(writes()).toEqual([]);
  }, 60000);

  it.each(["I didn't finish buy milk", "I didn't mean to finish buy milk", "unfinish buy milk", "uncheck buy milk", "I checked off buy milk by mistake", "buy milk isn't done yet", "not done", "put it back"])("a finished task is open again: %s", async (line) => {
    await plain();
    expect(await say("buy milk is done")).toMatch(/^Done: Buy milk Undo Open Task$/);
    expect((await live("Buy milk"))[0]!.data.done).toBe(true);
    await say(line);
    expect((await live("Buy milk"))[0]!.data.done).toBeFalsy();
    expect((await s.tasks.listTasks()).some((t) => /unfinish|didn/i.test(t.data.text))).toBe(false);
    expect(asked()).toBe(0);
  }, 60000);

  it("\"I didn't finish X\" says so, with its Undo", async () => {
    await plain();
    await say("buy milk is done");
    expect(await say("I didn't finish buy milk")).toMatch(/^Open Again: Buy milk Done Undo Open Task$/);
    await tap(/^Undo$/);
    expect((await live("Buy milk"))[0]!.data.done).toBe(true);
  }, 60000);

  it("a name that is not found is looked for in the Trash, and the answer carries Put Back and the door", async () => {
    await plain();
    await gone();
    for (const line of ["mark buy milk done", "move buy milk to friday", "rename buy milk to buy oat milk", "buy milk is done"]) {
      fresh();
      expect(await say(line), line).toMatch(/^Buy Milk Is in the Trash Task · Deleted \w{3}, \w{3} \d+ Nothing Was Changed Put Back Open the Trash Something Else Not Now$/);
      expect(writes()).toEqual([]);
    }
    // Asked to delete it again: said, and the way back with it.
    expect(await say("delete buy milk")).toMatch(/^Buy Milk Is Deleted Already Task · Deleted \w{3}, \w{3} \d+ · In the Trash Nothing Was Changed Put Back Open the Trash Something Else Not Now$/);
    await tap(/^Put Back$/);
    expect(await live("Buy milk")).toHaveLength(1);
  }, 60000);

  it("a name that is not found is looked for among the finished ones, and the answer carries Mark Not Done", async () => {
    await plain();
    await say("buy milk is done");
    expect(await say("move buy milk to friday")).toMatch(/^Buy Milk Is Finished Nothing Was Changed Mark Not Done Open All Tasks Something Else Not Now$/);
    expect(await say("undelete buy milk")).toMatch(/^Buy Milk Is Finished, Not Deleted Nothing Was Changed Mark Not Done Open All Tasks Something Else Not Now$/);
    await tap(/^Mark Not Done$/);
    expect((await live("Buy milk"))[0]!.data.done).toBeFalsy();
  }, 60000);

  it("asked for what was never deleted, it says so and points at the Trash; a thing to do is still a thing to do", async () => {
    await plain();
    expect(await say("undelete the lawn mower")).toMatch(/^Lawn Mower Is Not in the Trash What You Delete Is Kept There for 30 Days · Nothing Was Changed Open Trash$/);
    expect(await say("undelete call the plumber")).toMatch(/^Call the Plumber Is Still on Your List It Was Not Deleted\b/);
    fresh();
    // "Restore the deck" is a chore, and nothing of his is called that.
    expect(await say("restore the deck friday")).toMatch(/^Saved: Restore the Deck Due \w{3}, \w{3} \d+ Done Undo Make It a Reminder Open Task$/);
    expect(writes()).toEqual(["+ task Restore the Deck"]);
  }, 60000);

  it("a reminder that is turned off is still brought back the way it always was", async () => {
    await plain();
    await say("remind me every day to water the plants at 7am");
    await say("pause the plants reminder");
    expect(await say("bring back the plants reminder")).toMatch(/^Water the Plants · Reminder On Done Undo Open Reminder$/);
  }, 60000);
});

describe("E7 · a receipt says what kind of thing it made", () => {
  it("an answer that names a reminder calls it one too", async () => {
    await plain();
    await say("remind me every day to stretch at 7am");
    expect(await say("when is my stretch reminder")).not.toMatch(/Open Task$/);
    // Several at once are called what they are.
    expect(await say("add eggs and bread to the list")).toMatch(/^Saved 2 Tasks Eggs Bread Done Undo Eggs Bread$/);
  }, 60000);

  it("the link under it names the kind", async () => {
    await plain();
    expect(await say("remind me every day to stretch at 7am")).toMatch(/Done Undo Open Reminder$/);
    expect(await say("buy stamps")).toMatch(/^Saved: Buy Stamps Done Undo Open Task$/);
    expect(await say("dinner with Sam thursday 7pm")).toMatch(/Done Undo Open Event$/);
    expect(await say("note: the gate code is 4417")).toMatch(/Done Undo Open Note$/);
    expect(await say("add Sam Lee to my contacts")).toMatch(/Done Undo Open Contact$/);
  }, 60000);

  it("a thing to do on a day that became a task can be made a reminder, in one tap, with its Undo", async () => {
    await plain();
    expect(await say("call the dentist friday")).toMatch(/^Saved: Call the Dentist Due \w{3}, \w{3} \d+ Done Undo Make It a Reminder Open Task$/);
    const [was] = await live("Call the Dentist");
    expect(was!.data.reminder).toBeFalsy();
    fresh();
    await tap(/^Make It a Reminder$/);
    expect(thread()).toMatch(/Call the Dentist · Reminds You \w{3}, \w{3} \d+, \d+:\d\d [AP]M Done Undo Open Reminder$/);
    const [now] = await live("Call the Dentist");
    // The same record, never a second one.
    expect(now!.id).toBe(was!.id);
    expect(now!.data.reminder?.startDate).toBe(was!.data.due);
    await tap(/^Undo$/);
    expect((await live("Call the Dentist"))[0]!.data.reminder).toBeFalsy();
  }, 60000);

  it("and one that became a reminder can be made a task", async () => {
    await plain();
    expect(await say("remind me friday to call the vet")).toMatch(/^Saved: Call the Vet \w{3}, \w{3} \d+, 8:00 AM Just Once Done Undo Make It a Task Open Reminder$/);
    const [was] = await live("Call the Vet");
    await tap(/^Make It a Task$/);
    expect(thread()).toMatch(/Call the Vet · Now a Task, Due \w{3}, \w{3} \d+ Done Undo Open Task$/);
    const [now] = await live("Call the Vet");
    expect(now!.id).toBe(was!.id);
    expect(now!.data.reminder).toBeFalsy();
    expect(now!.data.due).toBe(was!.data.reminder!.startDate);
    await tap(/^Undo$/);
    expect((await live("Call the Vet"))[0]!.data.reminder?.time).toBe("08:00");
  }, 60000);

  it("nothing is offered where the other kind was never a fair reading", async () => {
    await plain();
    // No day; one that repeats; an hour he asked to be rung at; an alarm; a reminder with no time; an event.
    for (const line of ["buy stamps", "remind me every day to stretch at 7am", "remind me every Friday to send the invoices", "remind me to call mom tomorrow at 5pm", "set an alarm for 6am", "remind me to call Kim", "dinner with Sam thursday 7pm"])
      expect(await say(line), line).not.toMatch(/Make It a (?:Task|Reminder)/);
  }, 60000);
});

describe("E8a · a card talked past says it is not saved, with its day and time", () => {
  it("the folded row is the one control and says so", async () => {
    await open("off", { seed: { plain: true }, power: { eventAdd: "ask", eventMove: "ask" } });
    expect(await say("dinner with Sam thursday 7pm")).toMatch(/^Add to Your Calendar\? Dinner with Sam \w{3}, \w{3} \d+, 7:00 PM Approve Not Now$/);
    await say("buy stamps");
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatch(/^Add to Your Calendar\? Dinner with Sam \w{3}, \w{3} \d+, 7:00 PM Not Saved Yet$/);
    // No button was added to the row: it is one thing to tap.
    expect(document.querySelectorAll(".chat-thread .ask-row button button, .chat-thread .ask-row .cap").length).toBe(0);
    expect((await s.schedule.listEvents()).some((e) => e.data.title === "Dinner with Sam")).toBe(false);
  }, 60000);
});

describe("E10 and E12 · a how-to is answered with the page, in plain words", () => {
  it.each([
    ["How do I add a goal?", /^Type It Here, Like “new goal: read twelve books”, or Add One in Goals Open Goals$/],
    ["how do I delete a note?", /^Type “delete” and Its Name Here and It Asks First, or Open It in Notes Open Notes$/],
    ["how do I mark a goal done?", /^Type “mark … achieved” Here, or Open the Goal and Tap Mark Achieved Open Goals$/],
    ["how do I get a deleted note back", /^Type “bring back” and Its Name Here, or Find It in the Trash Open Trash$/],
    ["how do I pay a bill", /^Type “paid” and Its Name Here, or Open It in Finances Open Finances$/],
    ["how do I change the theme", /^How It Looks Is Changed on a Page of Its Own Open Appearance$/],
    ["where do I change my name?", /^Your Name, Your Password and Sign Out Are on One Page Open You$/],
    ["where are my notes?", /^Your Notes Are on Their Own Page Open Notes$/],
    ["where is my trash?", /^What You Delete Is Kept for 30 Days on Its Own Page Open Trash$/],
  ])("%s", async (line, says) => {
    await plain();
    fresh();
    expect(await say(line)).toMatch(says);
    expect(writes()).toEqual([]);
    expect(asked()).toBe(0);
  }, 60000);

  it("what it tells him to type is read by the app itself", async () => {
    await plain();
    expect(await say("new goal: read twelve books")).toMatch(/^New Goal: Read Twelve Books Done Undo Open Goal$/);
    expect(await say("new project: spring camp")).toMatch(/^New Project: Spring Camp Done Undo Open Project$/);
    expect(await say("add Sam Lee to my contacts")).toMatch(/^Added Sam Lee Done Undo Open Contact$/);
    expect(await say("note: the gate code is 4417")).toMatch(/^Saved: The Gate Code Is 4417 Done Undo Open Note$/);
    expect(await say("remind me to call mom at 8")).toMatch(/^Saved: Call Mom .* Open Reminder$/);
    expect(await say("dinner with Sam Thursday at 7")).toMatch(/^Saved: Dinner with Sam .* Open Event$/);
    expect(await say("spent 42 on gas")).toMatch(/^Saved: Gas /);
    expect(await say("electric bill 95 due Friday")).toMatch(/^Add Bill\? Electric Bill /);
    await tap(/^Approve$/);
    expect(await say("paid the electric bill")).toMatch(/^Paid: Electric Bill /);
    expect(await say("move dinner with Marco to 8")).toMatch(/^Moved Dinner with Marco, Now /);
    expect(await say("add milk to my camp ideas note")).toMatch(/^Added to Camp ideas Milk /);
    expect(await say("Sam’s number is 555-0100")).toMatch(/^Saved Sam's number /);
    expect(asked()).toBe(0);
  }, 60000);

  it.each(["how do I tell Marco I'm late", "how did the meeting go", "where do I meet Sam tomorrow", "how much did I spend"])("a line that only looks like one is left as it was: %s", async (line) => {
    await plain();
    expect(await say(line)).not.toMatch(/^Type |on (?:Their|Its) Own Page|Are on One Page/);
  }, 60000);
});

describe("E15 · nothing waiting is not a dead end", () => {
  it.each(["What am I waiting on?", "who am i waiting on", "who still hasnt gotten back to me"])("%s", async (line) => {
    await plain();
    expect(await say(line)).toMatch(/^Nothing Owed to You Track Something You’re Waiting On$/);
    const door = [...document.querySelectorAll<HTMLButtonElement>(".chat-thread button.answer-door")].at(-1)!;
    expect(door.textContent).toBe("Track Something You’re Waiting On");
  }, 60000);
});

describe("one number for what is open", () => {
  it("the conversation says the All Tasks page's number, and his reminders as their own", async () => {
    await plain();
    expect(await say("what's open")).toMatch(/^4 Open Finish the monthly report Call the plumber Email Josh about Friday Buy milk All Tasks$/);
    await say("remind me every day to stretch at 7am");
    await say("remind me to call mom tonight at 8");
    const all = await s.tasks.listTasks(), page = openCount(allTasks(all, todayISO()));
    expect(page).toBe(4);
    expect(openTasks(all, todayISO())).toHaveLength(page);
    expect(await say("what's open")).toMatch(new RegExp(`^${page} Open · 2 Reminders `));
    expect(await say("how many tasks do i have")).toMatch(new RegExp(`^${page} Tasks Open · 2 Reminders `));
  }, 60000);
});
