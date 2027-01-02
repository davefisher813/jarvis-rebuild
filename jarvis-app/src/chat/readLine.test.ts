import { describe, expect, it } from "vitest";
import { FIT_PLAIN, FIT_STEPS, FIT_TOOLS, dayAskAnswer, deleteCard, fitForAI, neverFiled, readClock, readDayAsk, readDelete, readErrand, readNeverMind, readNextAsk, readNonsense, readUndo, tasksToDelete } from "./readLine";
import { clockForModel, dayPlus, isoOf } from "../ai/clock";
import { chatSystemPrompt } from "./chatPrompt";
import { beforeHisLine, chatToolPrompt } from "./tools/toolPrompt";

// Dave's own phone, 22 December 2026, 10:37 PM: a question, a command, nonsense and a real thing to do were all answered "Saved:".
const now = new Date();

describe("what kind of line it is", () => {
  it("real things to do save without a question", () => {
    for (const s of ["Milk", "Marco 5pm", "Gym", "PT Thursday", "HVAC filter", "Call Mom", "Book flight to Boston", "Pay rent", "Dentist 9:30", "Rx refill", "BBQ w/ Tyrion", "TSA precheck", "Email Szymanski about the roster", "Return Kwame's drill", "Clear the garage", "Remove the old deck boards", "Empty the dishwasher", "Dr. Nguyen", "Fix the squeaky door", "Buy eggs", "Order new cleats", "Text Krzysztof", "psych appt", "Cancel Netflix", "Get rid of the old couch", "Wash the car", "Send invoice to Ridgeline", "Schedule haircut", "Plan the banquet", "Strengths workshop", "Call Dwyane", "NYC trip", "Finish monthly report"]) {
      expect(neverFiled(s), s).toBe(false);
    }
  });
  it("a delete is a delete, however it is put", () => {
    for (const s of ["Delete all my tasks.", "delete all tasks", "Can you please delete all of my tasks?", "Clear all my tasks", "get rid of all my tasks", "wipe my to-do list", "Hey HAiGEN, delete every task", "remove all the tasks", "I want you to delete all my tasks", "delete my tasks", "Go ahead and delete all my tasks now"]) {
      expect(readDelete(s), s).toEqual({ kind: "all", which: "all" });
    }
    expect(readDelete("delete all my completed tasks")).toEqual({ kind: "all", which: "done" });
    expect(readDelete("clear my overdue tasks")).toEqual({ kind: "all", which: "late" });
    expect(readDelete("delete all my Elite Squad tasks")).toEqual({ kind: "all", which: "all", area: "Elite Squad" });
    expect(readDelete("delete everything")).toMatchObject({ kind: "other" });
    expect(readDelete("delete all my tasks and notes")).toMatchObject({ kind: "other" });
    expect(readDelete("delete the task call the plumber")).toEqual({ kind: "one", query: "call the plumber", of: "task" });
    expect(readDelete("delete dentist")).toEqual({ kind: "one", query: "dentist" });
  });
  it("the kind he says it is stays with the name", () => {
    expect(readDelete("delete the contact Kim Lee")).toMatchObject({ kind: "one", query: "Kim Lee", of: "person" });
    expect(readDelete("remove the contact called Kim")).toMatchObject({ query: "Kim", of: "person" });
    expect(readDelete("delete the camp ideas note")).toMatchObject({ query: "camp ideas", of: "note" });
    // The kind may be part of the name, so his own words are kept beside it.
    expect(readDelete("delete the project files")).toMatchObject({ query: "files", of: "project", whole: "project files" });
    for (const s of ["remove the staples from the wall", "get rid of the goal posts", "clear the project room", "remove the bill collector"]) expect(readDelete(s), s).toBeNull();
  });
  it("nonsense is asked about, a name never is", () => {
    for (const s of ["xzqj kwzv blorp fnoodle", "asdfgh", "qwrtp zxcvb", "sdkjfh skdjfh", "???"]) expect(readNonsense(s), s).toBe(true);
    for (const s of ["Szczęsny", "Call Krzysztof Wojcik", "CVS", "rhythm", "ok", "🎂"]) expect(readNonsense(s), s).toBe(false);
    expect(readNonsense("fnyrd bzrak", ["Fnyrd Bzrak"])).toBe(false);
  });
  it("what it cannot do asks for the missing pieces", () => {
    expect(readErrand("Book me a flight to Boston.")).toEqual({ task: "Book Me a Flight to Boston".replace("Me ", ""), needs: expect.stringContaining("What day do you leave") });
    expect(readErrand("can you order a pizza")?.needs).toBeTruthy();
    // What is to be booked is what he just said. With an hour in it, "book that" is his own calendar.
    expect(readErrand("I gotta fly to Boston can you book that for me")?.task).toBe("I Gotta Fly to Boston");
    for (const s of ["dinner with Kim Friday at 7, can you book that", "I booked that for you"]) expect(readErrand(s), s).toBeNull();
    for (const s of ["Can you schedule lunch with Sam Friday", "send me a reminder", "Can you remind me to call Mom?", "Get me the notes on Ridgeline"]) expect(readErrand(s), s).toBeNull();
  });
});

describe("the app knows what day it is", () => {
  it("resolves a day itself, from the clock", () => {
    const t = isoOf(dayPlus(now, 1));
    for (const s of ["What's my schedule tomorrow.", "what is on my calendar tomorrow?", "What do I have tomorrow", "do I have anything tomorrow?", "my schedule for tomorrow", "Whats happening tomorrow"]) expect(readDayAsk(s)?.days, s).toEqual([t]);
    expect(readDayAsk("what's on my schedule this weekend?")?.days.length).toBeGreaterThan(0);
    expect(readDayAsk("what's on next week")?.days).toHaveLength(7);
    for (const s of ["What time is dinner tomorrow?", "what tasks are due tomorrow", "Lunch with Sam tomorrow", "Call Mom tomorrow", "am I free tomorrow at 3"]) expect(readDayAsk(s), s).toBeNull();
  });
  it("a weekend is two days, and the one with nothing on it is half of the answer", async () => {
    const ask = readDayAsk("what's on my schedule this weekend?", new Date(2027, 5, 16, 14))!, on = async (day: string) => (day === "2027-06-19" ? [{ id: "g", data: { title: "Game", start: "13:00", end: "15:00" } }] : []);
    expect((await dayAskAnswer(ask, on, [])).text).toBe("This Weekend \u00b7 1 Event\nSat \u00b7 Game \u00b7 1:00 PM to 3:00 PM\nSun \u00b7 Nothing Scheduled");
    // Something due that day is something, and a day by itself, a week, and a weekend with nothing in it at all say it once.
    expect((await dayAskAnswer(ask, on, [{ id: "t", data: { text: "Print the roster", due: "2027-06-20", done: false } }])).text).not.toContain("Nothing Scheduled");
    expect((await dayAskAnswer(ask, async () => [], [])).text).toBe("This Weekend \u00b7 Nothing Scheduled");
    expect((await dayAskAnswer(readDayAsk("what's on next week", new Date(2027, 5, 9, 14))!, on, [])).text).not.toContain("Nothing Scheduled");
  });
  it("is right one minute before midnight, over a clock change and at the year's end", () => {
    expect(readDayAsk("what's my schedule tomorrow", new Date(2026, 11, 31, 23, 59))?.days).toEqual(["2027-01-01"]);
    expect(readDayAsk("what's my schedule tomorrow", new Date(2026, 2, 7, 23, 59))?.days).toEqual(["2026-03-08"]);
    expect(readDayAsk("what's my schedule tomorrow", new Date(2026, 9, 31, 23, 30))?.days).toEqual(["2026-11-01"]);
    expect(readDayAsk("what's on next week", new Date(2026, 11, 27, 9))?.days[0]).toBe("2026-12-28");
  });
  it("says the date and the time", () => {
    const at = new Date(2026, 11, 22, 22, 37);
    expect(readClock("What's today's date?", at)).toBe("Tuesday, December 22, 2026");
    expect(readClock("what day is it", at)).toBe("Tuesday, December 22, 2026");
    expect(readClock("what day is it tomorrow", at)).toContain("Wednesday, December 23, 2026");
    expect(readClock("what time is it?", at)).toBe("10:37 PM");
    expect(readClock("what day is the banquet", at)).toBeNull();
  });
  it("both chat prompts carry the clock after the cached part, and never ask for it", () => {
    const at = new Date(2026, 11, 22, 22, 37);
    expect(clockForModel(at)).toContain("Today is 2026-12-22");
    expect(clockForModel(at)).toContain("Wednesday 2026-12-23");
    const plain = chatSystemPrompt("ctx");
    expect(plain.instructions).toContain(`Today is ${isoOf(new Date())}`);
    expect(plain.context).toBe("ctx");
    // With tools (26 December 2026), what never changes stands first and is the same letters every time; his records and the clock stand in front of his line.
    const [one, two] = [chatToolPrompt(), chatToolPrompt()];
    expect(one).toEqual(two);
    expect(JSON.stringify(one)).not.toMatch(/\b20\d\d-\d\d-\d\d\b/);
    const before = beforeHisLine("ctx", "CITE", true, at);
    expect(before).toContain("Today is 2026-12-22");
    expect(before.indexOf("ctx")).toBeLessThan(before.indexOf("CITE"));
    expect(before).toContain("From the app, not the person");
    expect(before.trimEnd().endsWith("What follows is what the person sent.)")).toBe(true);
  });
  it("answers with what is on it, and says so when nothing is", async () => {
    const ask = readDayAsk("What's my schedule tomorrow.")!;
    const a = await dayAskAnswer(ask, async () => [{ id: "b", data: { title: "Dinner", start: "19:00" } }, { id: "a", data: { title: "Practice", start: "08:30" } }], [{ data: { due: ask.days[0]!, done: false } }]);
    expect(a.text.replace(/^Tomorrow, .+?, \w+ \d+/, "Tomorrow")).toBe("Tomorrow · 2 Events · 1 Task Due\nPractice · 8:30 AM\nDinner · 7:00 PM");
    expect((await dayAskAnswer(ask, async () => [], [])).text.replace(/^Tomorrow, .+?, \w+ \d+/, "Tomorrow")).toBe("Tomorrow · Nothing Scheduled");
  });
});

describe("the delete card", () => {
  const row = (id: string, data: object) => ({ id, data: { text: id, done: false, ...data } });
  const rows = [row("a", {}), row("b", { done: true }), row("c", { due: "2020-01-01" }), row("bill", { bill: { amount: 1 } }), row("rem", { reminder: { time: "09:00" } })];
  it("takes tasks only, and only the ones the words name", () => {
    const ids = (w: "all" | "done" | "open" | "late" | "today") => tasksToDelete(rows as never, { kind: "all", which: w }, isoOf(now)).map((r) => r.id);
    expect(ids("all")).toEqual(["a", "b", "c"]);
    expect(ids("done")).toEqual(["b"]);
    expect(ids("late")).toEqual(["c"]);
  });
  it("counts them and says what stays", () => {
    const c = deleteCard(rows.slice(0, 3) as never, 2);
    expect(c.title).toBe("Delete 3 Tasks?");
    expect(c.yes).toBe("Delete 3 Tasks");
    expect(c.preview).toContain("2 Open · 1 Done");
    expect(c.preview).toContain("Bills and Reminders Stay");
  });
});

describe("a very long line", () => {
  it("a repeated string goes once with its count, a real long one keeps its start and its end", () => {
    const loop = fitForAI("testing the long message box ".repeat(2000));
    expect(loop.text.length).toBeLessThan(400);
    expect(loop.cut).toBe(false);
    const sentences = fitForAI("This is a test. ".repeat(3000));
    expect(sentences.text).toBe("This is a test. (repeated 3000 times)");
    const long = "START " + Array.from({ length: 4000 }, (_, i) => `word${i}`).join(" ") + " END";
    const f = fitForAI(long);
    expect(f.cut).toBe(true);
    expect(f.text.length).toBeLessThan(9300);
    expect(f.text.startsWith("START")).toBe(true);
    expect(f.text.endsWith("END")).toBe(true);
    expect(fitForAI("short")).toEqual({ text: "short", cut: false });
  });
});

it("a long message goes whole where there is room, and steps down only when it is refused", () => {
  const page = Array.from({ length: 14_000 }, (_, i) => `word${i}`).join(" ").slice(0, FIT_TOOLS);
  expect(page.length).toBe(100_000);
  expect(fitForAI(page, FIT_TOOLS)).toEqual({ text: page, cut: false });
  expect(fitForAI(page + "x", FIT_TOOLS).cut).toBe(true);
  expect(fitForAI(page).text.length).toBeLessThan(FIT_PLAIN + 300);
  for (const room of FIT_STEPS) expect(fitForAI(page, room).text.length).toBeLessThan(room + 300);
  expect([FIT_TOOLS, ...FIT_STEPS]).toEqual([100_000, 50_000, 9000, 3000]);
});

describe("looking back, and taking it back", () => {
  it("last Tuesday is the one that has been", () => {
    const at = new Date(2026, 11, 23, 12); // a Wednesday
    expect(readDayAsk("What did I have last Tuesday", at)!.days).toEqual(["2026-12-22"]);
    expect(readDayAsk("What did I have on Wednesday", at)!.days).toEqual(["2026-12-16"]);
    expect(readDayAsk("what did i have last week", at)!.days[0]).toBe("2026-12-14");
    expect(readDayAsk("what do i have Tuesday", at)!.days).toEqual(["2026-12-29"]);
  });
  it("a no over a card is a no, and a real line is not", () => {
    for (const t of ["actually never mind", "Never mind.", "nvm", "no", "cancel that", "wait, no"]) expect(readNeverMind(t), t).toBe(true);
    for (const t of ["No meeting Friday", "cancel lunch with Sam", "stop by the bank", "what's my schedule tomorrow"]) expect(readNeverMind(t), t).toBe(false);
  });
});

it("after midnight, tomorrow says which day it means", () => {
  expect(readDayAsk("What's my schedule tomorrow", new Date(2026, 11, 23, 0, 27))!.label).toBe("Tomorrow, Thursday, Dec 24");
  expect(readDayAsk("What's my schedule tomorrow", new Date(2026, 11, 23, 12))!.label).toBe("Tomorrow");
});

it("the short words for next and undo do not swallow real lines", () => {
  for (const t of ["what's next", "Whats next?", "when is my next meeting", "First thing tomorrow?", "how much time until my next event"]) expect(readNextAsk(t), t).not.toBeNull();
  for (const t of ["next week buy eggs", "what's next for the roof project", "first thing to fix"]) expect(readNextAsk(t), t).toBeNull();
  for (const t of ["undo that", "that last thing put it back", "What you just changed a second ago take it back", "reverse what just happened", "can you make it go back to how it was"]) expect(readUndo(t), t).toBe(true);
  for (const t of ["what you just did was great", "the last thing I need is another meeting", "put it back on the shelf by Friday"]) expect(readUndo(t), t).toBe(false);
  for (const t of ["undo the bolts on the gate", "put back the ladder"]) expect(readUndo(t), t).toBe(false);
});

describe("what is due on a day he names (10/10 item 28)", () => {
  const wed = new Date(2026, 11, 23, 10, 0); // a Wednesday
  it("reads the day the way the schedule's reader does, and leaves today's list and other questions alone", async () => {
    const { readDueAsk } = await import("./readLine");
    expect(readDueAsk("What's due Friday?", wed)?.days).toEqual(["2026-12-25"]);
    expect(readDueAsk("what tasks are due tomorrow", wed)?.days).toEqual(["2026-12-24"]);
    expect(readDueAsk("anything due this week?", wed)?.days).toHaveLength(5);
    expect(readDueAsk("what's due next week", wed)?.days).toHaveLength(7);
    expect(readDueAsk("show my tasks for Friday", wed)?.only).toBe("tasks");
    for (const s of ["what's due", "what's due today", "Call mom tomorrow", "Rent is due Friday", "what bills are due Friday", "what's due at 3pm tomorrow"]) expect(readDueAsk(s, wed), s).toBeNull();
  });
  it("names each task and gives a way into it, on the due answer and on the day's", async () => {
    const { readDueAsk } = await import("./readLine");
    const tasks = [{ id: "t1", data: { text: "call the dentist", due: "2026-12-25", done: false } }, { id: "t2", data: { text: "old one", due: "2026-12-25", done: true } }];
    const a = await dayAskAnswer(readDueAsk("What's due Friday?", wed)!, async () => [{ id: "e", data: { title: "Lunch", start: "12:00" } }], tasks);
    expect(a.text).toBe("Friday, Dec 25 · 1 Task Due\nCall the Dentist · Due");
    expect(a.refs).toEqual([{ kind: "task", id: "t1", label: "call the dentist" }]);
    expect((await dayAskAnswer(readDueAsk("What's due tomorrow?", wed)!, async () => [], tasks)).text).toBe("Tomorrow · Nothing Due");
    const day = await dayAskAnswer(readDayAsk("What's on Friday?", wed)!, async () => [], tasks);
    expect(day.text).toBe("Friday, Dec 25 · Nothing Scheduled · 1 Task Due\nCall the Dentist · Due");
    expect(day.refs).toEqual([{ kind: "task", id: "t1", label: "call the dentist" }]);
  });
});
