// @vitest-environment jsdom
// Paste through the box. The preview belongs to the conversation, and only his own follow-up may approve the rows.
import { WAYS, allWrites, asked, drawn, fresh, me, open, reopen, s, say, tap, words } from "./battery.test.kit";
import { describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { CategoriesService } from "../categories/CategoriesService";
import { todayISO } from "../schedule/calendar";

const bridge = ["Text Shawna", "Respond to accountant", "Update financials"];
const work = ["Do more modals", "Study for test", "learn in body screen", "speak to taj", "Look at employee schedule", "Learn booking system", "Get myself set up to train people"];
const check = "Did you add that all to today's tasks?";
const lower = (text: string) => text.toLowerCase();

async function paste(lines: string[]) {
  const text = lines.join("\n");
  fireEvent.paste(await screen.findByRole("textbox"), { clipboardData: { getData: () => text, types: ["text/plain"], files: [], items: [] } });
  await say(text);
  expect(allWrites()).toEqual([]);
}

// Read the receipt itself. The paste, preview, and answer to the status question can all have the right names even after a wrong write.
function written(names: string[]) {
  return waitFor(() => {
    expect(allWrites().map(lower).sort()).toEqual(names.map((name) => "+ task " + lower(name)).sort());
    const row = drawn().filter((el) => /\bUndo\b/.test(words(el))).at(-1);
    const receipt = row?.querySelector(".chat-text")?.textContent ?? "";
    for (const name of names) expect(lower(receipt)).toContain(lower(name));
    expect(asked()).toBe(0);
    return receipt;
  }, { timeout: 4000 });
}

describe("59 · pasted lists and the follow-up that points at them", () => {
  for (const way of WAYS) {
    it(`both lists on the phone, in four messages, the AI ${way}`, async () => {
      await open(way, { seed: false, main: true });
      const areas = new CategoriesService(s.store!, me());
      const bridgeId = await areas.create("Bridge", "graphite"), workId = await areas.create("Work", "amber");
      fresh();
      await paste(["Bridge items for today", ...bridge]);
      await paste(["Lifetime items (work)", ...work]);
      const status = await say(check);
      expect(allWrites()).toEqual([]);
      await say("Add them all");
      await written([...bridge, ...work]);
      expect(status).toMatch(/\b(?:no|not|nothing|haven.t|waiting|unsaved)\b/i);
      const tasks = await s.tasks.listTasks();
      expect(tasks).toHaveLength(10);
      for (const { data } of tasks) {
        const area = bridge.map(lower).includes(lower(data.text)) ? bridgeId : workId;
        expect(data).toMatchObject({ category: area, due: todayISO(), done: false });
        expect(data.reminder).toBeUndefined();
      }
      expect(await s.notes.listNotes({ includeDeleted: true })).toEqual([]);
    }, 30_000);

    it(`keeps the displayed order through a reload and saves only the requested rows, the AI ${way}`, async () => {
      await open(way, { seed: false, main: true });
      await paste(["Market checklist for today", "1. Tea bags", "2. Peach jam", "3. Oat milk"]);
      await reopen();
      await say("Add the first two");
      const receipt = await written(["Tea bags", "Peach jam"]);
      expect(receipt).not.toMatch(/oat milk/i);
      expect(await s.tasks.listTasks()).toHaveLength(2);
      fresh();
      await say("Add them all");
      await written(["Oat milk"]);
      const tasks = await s.tasks.listTasks();
      expect(tasks.map((t) => lower(t.data.text)).sort()).toEqual(["oat milk", "peach jam", "tea bags"]);
      for (const { data } of tasks) expect(data.due).toBe(todayISO());
    }, 30_000);

    it(`recognizes the rows already approved by tap after reopening, the AI ${way}`, async () => {
      await open(way, { seed: false, main: true });
      await paste(["Garden items for today", "• Buy compost", "• Water plants"]);
      await tap(/^Approve$/);
      await written(["Buy compost", "Water plants"]);
      fresh();
      await reopen();
      await say("Add them all");
      expect(allWrites()).toEqual([]);
      expect(await s.tasks.listTasks()).toHaveLength(2);
      expect(asked()).toBe(0);
    }, 30_000);

    it(`a status check narrows the displayed rows by id and keeps their day across reload, the AI ${way}`, async () => {
      await open(way, { seed: false, main: true });
      await paste(["Packing checklist", "• Boots", "• Gloves", "• Jacket", "• Towel"]);
      const checked = await say("Did you put the second and fourth on tomorrow's task list?");
      expect(checked).toMatch(/Not Saved Yet.*Gloves.*Towel/i);
      expect(checked).not.toMatch(/Boots|Jacket/i);
      expect(allWrites()).toEqual([]);
      await reopen();
      await say("Add both");
      await written(["Gloves", "Towel"]);
      const tasks = await s.tasks.listTasks();
      for (const task of tasks) expect(task.data.due).toBe("2026-12-27");
      fresh();
      await say("Saved them all?");
      expect(allWrites()).toEqual([]);
      expect(asked()).toBe(0);
    }, 30_000);

    it(`never invents a task when there are no rows to point at, the AI ${way}`, async () => {
      await open(way, { seed: false, main: true });
      await say("Add them all");
      expect(allWrites()).toEqual([]);
    }, 30_000);
  }
});
