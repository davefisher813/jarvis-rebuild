import { describe, it, expect } from "vitest";
import { areaWords } from "./areaWords";
import type { TaskItem } from "../tasks/TasksService";

const tk = (id: string, due: string | null, category = "work", done = false): TaskItem => ({ id, data: { text: "Task " + id, category, due, done } } as unknown as TaskItem);

describe("an area card says what HAiGEN sees (remodel stage 2b, audit item 6)", () => {
  const today = "2030-03-10";
  const now = new Date("2030-03-10T12:00:00").getTime();
  it("names late, due today and done this week, and the task it would deal next", () => {
    const tasks = [tk("a", "2030-03-08"), tk("b", today), tk("c", null), tk("d", today, "home"), tk("e", today, "work", true)];
    const samples = [{ t: now - 3600000, cat: "work" }, { t: now - 8 * 86400000, cat: "work" }, { t: now - 3600000, cat: "home" }];
    const w = areaWords("work", tasks, samples, today, now);
    expect(w.facts).toEqual([{ text: "1 Late", tone: "red" }, { text: "1 Due Today", tone: "warn" }, { text: "1 Done This Week" }]);
    expect(w.next).toBe("Task a");
  });
  it("an area with nothing pressing counts what is open, and an empty one says so", () => {
    expect(areaWords("work", [tk("c", null)], [], today, now)).toMatchObject({ facts: [{ text: "1 Open" }], next: "Task c", late: 0, due: 0 });
    expect(areaWords("work", [], [], today, now)).toMatchObject({ facts: [{ text: "Nothing Open" }], next: null, late: 0, due: 0 });
  });
});
