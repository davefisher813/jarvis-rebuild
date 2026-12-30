import { describe, it, expect } from "vitest";
import { readWhatNow, whatNowAnswer, readFind, findAnswer } from "./oneDoor";
import { runSearch } from "../search/search";
import type { TaskItem } from "../tasks/TasksService";
import { daysBetween } from "../schedule/calendar";
import { weekdayShortDate } from "../shared/dateFormat";

// The remodel, stage 1 (Alfred's audit on Dave's order, 2026-12-19): "What should I do now is the Briefing's job and the talk
// bar's job." "Asking is searching now. The talk bar does it." Both answer from the records, with no model.
const today = new Date().toISOString().slice(0, 10);
const task = (id: string, text: string, due?: string): TaskItem => ({ id, data: { text, done: false, ...(due ? { due } : {}) } } as unknown as TaskItem);

describe("the one door", () => {
  it("reads what-now in the ways people ask it", () => {
    for (const q of ["What should I do now?", "what now", "What should I work on next", "what's my next task"]) expect(readWhatNow(q), q).toBe(true);
    expect(readWhatNow("What should I eat")).toBe(false);
  });

  it("answers what-now with the Focus sheet's pick and its reason", () => {
    const a = whatNowAnswer([task("a", "Call the plumber", today), task("b", "Someday thing")], today);
    expect(a.text).toBe("Do This Next · Due Today");
    expect(a.refs).toEqual([{ kind: "task", id: "a", label: "Call the plumber" }]);
    expect(whatNowAnswer([], today).text).toBe("Nothing Open · You're Clear");
  });

  it("reads a search, and leaves a bare Find as a capture", () => {
    expect(readFind("Search plumber")).toBe("plumber");
    expect(readFind("search for the invoice")).toBe("invoice");
    expect(readFind("Where did I put my passport?")).toBe("passport");
    expect(readFind("Find the passport")).toBeNull();
  });

  it("answers a search with every hit as a ref the thread opens", () => {
    const r = runSearch("plumber", { tasks: [task("a", "Call the plumber")], events: [], notes: [], people: [], projects: [], accounts: [], goals: [], categories: [] });
    expect(findAnswer(r, "plumber")).toEqual({ text: "1 Found", refs: [{ kind: "task", id: "a", label: "Call the plumber" }] });
    // Search-overflow C (Dave, 22 December 2026): the group holding the best match leads, and nothing is cut.
    const many = runSearch("rink", { tasks: Array.from({ length: 14 }, (_, i) => task("t" + i, "Ask about the rink " + i)), events: [], notes: [], people: [], accounts: [], goals: [], categories: [],
      projects: [{ id: "p", data: { title: "Rink", status: "active", category: "work" } }] as never });
    const found = findAnswer(many, "rink");
    expect(found.refs[0]).toEqual({ kind: "project", id: "p", label: "Rink", area: "work" });
    expect(found.refs).toHaveLength(15);
    const none = runSearch("zzz", { tasks: [], events: [], notes: [], people: [], projects: [], accounts: [], goals: [], categories: [] });
    expect(findAnswer(none, "zzz").text).toBe('Nothing Matching "Zzz"');
  });
});

import { readTaskList, taskListAnswer, readBigger, biggerAnswer } from "./oneDoor";
import { allTasks, openCount, openTasks } from "../tasks/allTasks";

describe("the task lists and the bigger picture fold into the talk bar (remodel stage 2b, audit items 7 to 10)", () => {
  const today = "2030-03-10";
  const tk = (id: string, due: string | null, done = false) => ({ id, data: { text: "Task " + id, due, done } }) as never;
  it("reads the questions Today's doors ask, and leaves other words alone", () => {
    expect(readTaskList("What's due today?")).toBe("due");
    expect(readTaskList("what’s late")).toBe("late");
    expect(readTaskList("What's overdue?")).toBe("late");
    expect(readTaskList("What's open?")).toBe("open");
    expect(readTaskList("Show my tasks")).toBe("open");
    expect(readTaskList("Buy milk")).toBeNull();
    for (const q of ["What tasks are late?", "Which tasks are overdue", "Do I have anything overdue?", "Any late tasks?", "Show me my overdue tasks", "What am I late on?"]) expect(readTaskList(q), q).toBe("late");
    for (const q of ["What tasks are due today?", "What tasks do I have today?", "Is there anything due today", "Show me today's tasks".replace("'s", "") , "What do I have due today?"]) expect(readTaskList(q), q).toBe("due");
    for (const q of ["What tasks are still open?", "Show open tasks", "What tasks do I have left?"]) expect(readTaskList(q), q).toBe("open");
    for (const q of ["What do I have today?", "Anything today?", "Open the garage", "Late dinner with Marco", "What is due diligence"]) expect(readTaskList(q), q).toBeNull();
    expect(readBigger("How are my goals?")).toBe("goals");
    expect(readBigger("Where do my projects stand")).toBe("projects");
    expect(readBigger("Goals for the year")).toBeNull();
  });
  it("answers each list from the records, every task a ref, done ones left out", () => {
    const tasks = [tk("late", "2030-03-01"), tk("due", today), tk("later", "2030-04-01"), tk("none", null), tk("done", "2030-03-01", true)];
    // Each says when it is due or how late it is: "2 Due Today" with nothing under it is a count, and he asked what they are (27 December 2026).
    expect(taskListAnswer("late", tasks, today)).toEqual({ text: "1 Late", refs: [{ kind: "task", id: "late", label: "Task late", when: `${daysBetween("2030-03-01", today)} Days Late` }] });
    expect(taskListAnswer("due", tasks, today).refs.find((r) => r.id === "due")).toMatchObject({ when: "Due Today" });
    expect(taskListAnswer("open", tasks, today).refs.find((r) => r.id === "later")).toMatchObject({ when: `Due ${weekdayShortDate("2030-04-01")}` });
    expect(taskListAnswer("open", tasks, today).refs.find((r) => r.id === "none")).not.toHaveProperty("when");
    expect(taskListAnswer("due", tasks, today).refs.map((r) => r.id).sort()).toEqual(["due", "late"]);
    expect(taskListAnswer("open", tasks, today).refs).toHaveLength(4);
    // Thirteen late are thirteen links: the list says the count and opens in full.
    expect(taskListAnswer("late", Array.from({ length: 13 }, (_, i) => task("x" + i, "Old " + i, "2020-01-01")), today).refs).toHaveLength(13);
    expect(taskListAnswer("late", [], today)).toEqual({ text: "Nothing Late", refs: [] });
  });
  // ONE COUNT (Dave's walk of 28 December 2026: the conversation said 17 open and the All Tasks page said 14). The number is the page's, and a reminder is
  // said as its own number: the page has never called one a task.
  it("says the All Tasks page's own number for what is open, and his reminders beside it", () => {
    const rem = (id: string) => ({ id, data: { text: "Ring " + id, done: false, reminder: { time: "08:00", repeat: { kind: "daily" } } } }) as never;
    const held = { id: "held", data: { text: "Task held", due: null, done: false, blockedBy: { what: "the permit", since: "2030-03-01" } } } as never;
    const tasks = [tk("late", "2030-03-01"), tk("due", today), tk("later", "2030-04-01"), tk("none", null), held, tk("done", "2030-03-01", true), rem("a"), rem("b"), rem("c")];
    const page = openCount(allTasks(tasks, today)), a = taskListAnswer("open", tasks, today);
    expect(openTasks(tasks, today)).toHaveLength(page);
    expect(a.text).toBe(`${page} Open \u00b7 3 Reminders`);
    expect(a.refs.filter((r) => !r.as)).toHaveLength(page);
    expect(a.refs.filter((r) => r.as === "reminder").map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(taskListAnswer("open", [tk("one", null), rem("a")], today).text).toBe("1 Open \u00b7 1 Reminder");
    expect(taskListAnswer("open", [rem("a")], today).text).toBe("Nothing Open \u00b7 1 Reminder");
    expect(taskListAnswer("open", [tk("one", null)], today).text).toBe("1 Open");
    expect(taskListAnswer("open", [tk("done", null, true)], today)).toEqual({ text: "Nothing Open", refs: [] });
  });
  it("names goals and projects as refs to open", () => {
    expect(biggerAnswer("goals", [{ id: "g", title: "Run", facts: ["No Tasks Yet"] }])).toEqual({ text: "1 Goal", refs: [{ kind: "goal", id: "g", label: "Run" }] });
    expect(biggerAnswer("projects", [])).toEqual({ text: "No Active Projects", refs: [] });
  });
});

import { readWaiting, waitingAnswer } from "./oneDoor";

describe("Waiting folds into the talk bar (remodel stage 3, audit item 17: \"Email Waiting FOLDS IN\")", () => {
  it("reads the asks for the whole list, and nothing near them", () => {
    for (const q of ["What am I waiting on?", "what am i waiting for", "Who owes me", "show my waiting", "What’s outstanding?"]) expect(readWaiting(q), q).toBe(true);
    for (const q of ["waiting on Josh to call", "Remind me what I'm waiting on tomorrow", "What's due today?"]) expect(readWaiting(q), q).toBe(false);
  });

  it("answers the open records only, the earliest follow-up first, each a link to its record", () => {
    const w = (id: string, status: string, followUpOn?: string) => ({ id, data: { title: "T " + id, status, ...(followUpOn ? { followUpOn } : {}) } });
    const a = waitingAnswer([w("c", "open"), w("b", "open", "2026-12-20"), w("a", "open", "2026-12-15"), w("d", "resolved", "2026-12-01")]);
    expect(a.text).toBe("3 Waiting");
    expect(a.refs.map((r) => [r.kind, r.id])).toEqual([["waiting", "a"], ["waiting", "b"], ["waiting", "c"]]);
    expect(waitingAnswer([w("d", "resolved")])).toEqual({ text: "Nothing You're Waiting On", refs: [] });
  });
});

import { readNotes, notesAnswer } from "./oneDoor";

describe("Notes are asked for at the talk bar (remodel stage 4, audit item 18: \"Notes are memory ... Nothing is deleted; it moves\")", () => {
  it("reads the notes asks, and leaves the rest to the other lanes", () => {
    expect(readNotes("Show my notes")).toBe("");
    expect(readNotes("my notes")).toBe("");
    expect(readNotes("Notes about the roster?")).toBe("the roster");
    expect(readNotes("find my notes on Calder")).toBe("Calder");
    expect(readNotes("What did I write about Marco?")).toBe("Marco");
    for (const q of ["Note to self buy milk", "find my keys", "notes", "What's due today?"]) expect(readNotes(q), q).toBeNull();
  });

  it("answers the notes newest first, each a link that opens it; says so plainly when there are none", () => {
    const n = (id: string, t: number, title = "N " + id) => ({ id, serverTime: t, data: { title } });
    const a = notesAnswer([n("a", 1), n("b", 3), n("c", 2, "  ")], "");
    expect(a.text).toBe("3 Notes");
    expect(a.refs.map((r) => [r.kind, r.id, r.label])).toEqual([["note", "b", "N b"], ["note", "c", "Untitled"], ["note", "a", "N a"]]);
    expect(notesAnswer([], "")).toEqual({ text: "No Notes Yet", refs: [] });
    expect(notesAnswer([], "roster").text).toBe('No Notes About "Roster"');
  });
});
