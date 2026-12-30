// @vitest-environment jsdom
// 10/10 ITEM 28 (Astra): "Show where it went, how to correct it and how to find it tomorrow." Every phrase the line offers must be one
// the app reads in code, with the AI off: the test asks each of them of the real readers.
import { describe, it, expect, beforeEach } from "vitest";
import { closeFirstWin, firstWinDone, firstWinLine } from "./firstWin";
import { readDayAsk, readDueAsk } from "./readLine";
import { readTaskList } from "./oneDoor";
import { correctionLead, resolveCorrection } from "../paste/correction";

const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
const plus = (n: number) => { const d = new Date(today + "T12:00:00"); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const asked = (line: string) => [...line.matchAll(/Ask “([^”]+)”/g)].map((m) => m[1]!);

beforeEach(() => localStorage.clear());

describe("the first thing a new person saves", () => {
  it("says where it is, how to change it and the words that find it, and those words are read in code", () => {
    const due = firstWinLine({ kind: "task", title: "Call the dentist", due: plus(2) }, today)!;
    expect(due).toMatch(/^It’s in All Tasks, in the menu, due \w+day · Say “change it to …” to fix it · Ask “what’s due \w+day\?” to find it again$/);
    expect(readDueAsk(asked(due)[0]!)?.days).toEqual([plus(2)]);

    const tomorrow = firstWinLine({ kind: "task", title: "x", due: plus(1) }, today)!;
    expect(tomorrow).toMatch(/due \w+day · /); // the day's own name, which is the word he most likely used
    expect(readDueAsk(asked(tomorrow)[0]!)?.days).toEqual([plus(1)]);

    const now = firstWinLine({ kind: "task", title: "x", due: today }, today)!;
    expect(readTaskList(asked(now)[0]!)).toBe("due");

    const bare = firstWinLine({ kind: "task", title: "x" }, today)!;
    expect(bare).toBe("It’s in All Tasks, in the menu · Say “change it to …” to fix it · Ask “what’s open?” to find it again");
    expect(readTaskList(asked(bare)[0]!)).toBe("open");

    const ev = firstWinLine({ kind: "event", title: "Dinner", date: plus(3), start: "19:00" }, today)!;
    expect(ev).toMatch(/^It’s on your schedule, \w+day at 7:00 PM · Say “move it to …” to change it · Ask “what’s on \w+day\?” to find it again$/);
    expect(readDayAsk(asked(ev)[0]!)?.days).toEqual([plus(3)]);

    // A day too far out to ask for by its name is not offered as words to ask.
    expect(asked(firstWinLine({ kind: "task", title: "x", due: plus(20) }, today)!)).toEqual(["what’s open?"]);
    expect(firstWinLine({ kind: "event", title: "x", date: plus(20), start: "09:00" }, today)).not.toContain("Ask");
    // The way to change it is one the correction reader takes.
    expect(resolveCorrection(correctionLead("change it to Call the orthodontist")!, [])).toMatchObject({ kind: "retitle" });
    // A kind with no such words gets no line.
    expect(firstWinLine({ kind: "fact", title: "x" }, today)).toBeNull();
  });

  it("is over for good once said, per account", () => {
    expect(firstWinDone("a")).toBe(false);
    closeFirstWin("a");
    expect(firstWinDone("a")).toBe(true);
    expect(firstWinDone("b")).toBe(false);
  });
});
