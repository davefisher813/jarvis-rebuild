import { describe, expect, it } from "vitest";
import { goneNamed, goneSays, readGetBack, restoreOf, type Gone } from "./getBack";
import { todayISO } from "../schedule/calendar";
import { weekdayShortDate } from "../shared/dateFormat";

// GETTING A THING BACK IS READ AS THE SHAPE OF A SENTENCE (Dave, 28 December 2026: "Everything should be EASY for users"): a word for back, and the name
// of a thing. "Restore buy milk" was saved as a task called Restore Buy Milk. What is read here is only what he asks for; whether a thing by that name
// was really deleted is the conversation's to look up (oneThing.ts, gettingBack), and where none was, a chore stays a chore.

describe("the words that ask for something back", () => {
  it.each([
    ["restore buy milk", "buy milk"], ["Bring back buy milk.", "buy milk"], ["bring buy milk back", "buy milk"], ["get back the camp ideas note", "camp ideas"], ["can you recover my grocery list", "grocery"],
    ["put the dentist back on my calendar", "dentist"], ["I want the plumber task back", "plumber"], ["please restore Dinner with Sam", "Dinner with Sam"], ["get buy milk out of the trash", "buy milk"], ["pull the dentist from my trash", "dentist"],
  ])("%s", (line, query) => { const r = readGetBack(line)!; expect(r.query).toBe(query); expect(r.must).toBe(false); });

  it.each([
    ["undelete buy milk", "buy milk"], ["un-delete the camp ideas note", "camp ideas"], ["restore buy milk from the trash", "buy milk"], ["get the plumber task back from the trash", "plumber"],
    ["bring back the deleted grocery note", "grocery"], ["restore the note I just deleted", "note"], ["I want my deleted roster back", "roster"],
  ])("can mean nothing else: %s", (line, query) => { const r = readGetBack(line)!; expect(r.query).toBe(query); expect(r.must).toBe(true); });

  it("hears the kind when he says it", () => {
    expect(readGetBack("restore the camp ideas note")!.of).toBe("note");
    expect(readGetBack("bring back the marathon goal")!.of).toBe("goal");
    expect(readGetBack("undelete the dentist reminder")!.of).toBe("reminder");
    expect(readGetBack("restore buy milk")!.of).toBeUndefined();
  });

  it("\"bring back\" is also said of a finished task and of a reminder turned off", () => {
    expect(readGetBack("bring back buy milk")!.reopens).toBe(true);
    expect(readGetBack("restore buy milk")!.reopens).toBe(false);
  });

  // A pointing word is the last change taken back, read where that is (readLine.ts, readUndo); and a place he is going is no name for a thing.
  it.each(["put it back", "bring it back", "restore that", "undelete everything", "get back to Marco", "recover from the flu", "bring back", "I want to go back", "back up the files", "call Marco back",
    "bring the ladder back to Marco", "get Marco back on the phone", "what did I delete", "delete buy milk", "restore", "pay Kim back Friday", "take the trash out", "get the trash cans from the curb"])("leaves alone: %s", (line) => expect(readGetBack(line)).toBeNull());
});

describe("which deleted thing his words name", () => {
  const on = todayISO();
  const gone: Gone[] = [{ of: "task", id: "t1", title: "Buy milk", on }, { of: "task", id: "t2", title: "Buy milk and eggs", on }, { of: "note", id: "n1", title: "Camp ideas", on }, { of: "reminder", id: "r1", title: "Call Mom", on }, { of: "goal", id: "g1", title: "Read Twelve Books", on }];
  it("the one called exactly that wins over one that only holds the words", () => expect(goneNamed("buy milk", undefined, gone).map((g) => g.id)).toEqual(["t1"]));
  it("a kind he says narrows it, and a reminder answers to task", () => {
    expect(goneNamed("camp ideas", "note", gone).map((g) => g.id)).toEqual(["n1"]);
    expect(goneNamed("camp ideas", "task", gone)).toEqual([]);
    expect(goneNamed("call mom", "task", gone).map((g) => g.id)).toEqual(["r1"]);
  });
  it("nothing by that name is nothing, never the nearest thing", () => expect(goneNamed("lawn mower", undefined, gone)).toEqual([]));
  it("told as news it must be its own name", () => {
    expect(goneNamed("milk", undefined, gone, { exactly: true })).toEqual([]);
    expect(goneNamed("buy milk", undefined, gone, { exactly: true }).map((g) => g.id)).toEqual(["t1"]);
  });
  it("says what it is and the day it was deleted, and puts back that one record", () => {
    expect(goneSays(gone[0]!)).toBe(`Task · Deleted ${weekdayShortDate(on)}`);
    expect(goneSays({ ...gone[3]!, on: "" })).toBe("Reminder · Deleted");
    expect(restoreOf(gone[2]!)).toEqual({ kind: "restore", of: "note", id: "n1", title: "Camp ideas" });
  });
});
