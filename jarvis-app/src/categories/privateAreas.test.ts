import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Store, InMemoryAdapter } from "@core";
import { CategoriesService } from "./CategoriesService";
import { inPrivateArea, rememberPrivateAreas } from "./privateAreas";
import { runSearch, buildSuggestionIndex, type SearchInput } from "../search/search";
import { planDayUserMessage } from "../schedule/planDayAI";
import type { Sources } from "../search/find";
import { makeReadTools } from "../chat/tools/readTools";

// fine:96 "Exclude private spaces unless unlocked" (Dave, 22 December 2026: where a pick and the current app disagree, the pick wins).
beforeEach(() => rememberPrivateAreas([]));
afterEach(() => rememberPrivateAreas([]));

const all = (area: string): SearchInput => ({
  tasks: [{ id: "t1", data: { text: "Clinic forms", category: area } }, { id: "t2", data: { text: "Clinic parking", projectId: "p1" } }, { id: "t3", data: { text: "Clinic snacks" } }],
  events: [{ id: "e1", data: { title: "Clinic visit", category: area, date: "2026-01-05", start: "09:00" } }],
  notes: [{ id: "n1", data: { title: "Clinic notes", category: area, blocks: [], connections: [] } }],
  people: [{ id: "c1", data: { name: "Clinic desk", categoryIds: [area] } }],
  projects: [{ id: "p1", data: { title: "Clinic move", category: area } }],
  goals: [{ id: "g1", data: { title: "Clinic goal", tags: [area] } }],
  decisions: [{ id: "d1", data: { decision: "Clinic first", linkedType: "project", linkedId: "p1" } }],
  accounts: [], categories: [{ id: area, data: { name: "Clinic", color: "blue", order: 0 } }],
}) as unknown as SearchInput;

describe("a private area", () => {
  it("leaves search and its suggestions, with everything filed in it, and comes back when it is turned off", async () => {
    const svc = new CategoriesService(new Store(new InMemoryAdapter()), "u1");
    const id = (await svc.create("Clinic", "blue"))!;
    const count = () => Object.values(runSearch("clinic", all(id))).reduce((n, l) => n + l.length, 0);
    expect(count()).toBe(10);
    await svc.update(id, { private: true });
    const r = runSearch("clinic", all(id));
    expect(r.tasks.map((t) => t.id)).toEqual(["t3"]);
    expect(count()).toBe(1);
    expect(buildSuggestionIndex(all(id))).not.toContain("visit");
    await svc.update(id, { private: false });
    expect(count()).toBe(10);
    expect(inPrivateArea({ category: id })).toBe(false);
  });
  it("is not read by the chat's schedule lookup, and Plan My Day sends its time and not its words", async () => {
    rememberPrivateAreas([{ id: "a", data: { name: "Clinic", color: "blue", order: 0, private: true } }]);
    const d = all("a");
    const tools = makeReadTools({ everything: async () => ({ src: d as unknown as Sources, unread: [] }), events: async () => d.events, tasks: async () => d.tasks, spent: async () => [], mail: async () => null, said: async () => ({ all: [], sent: [] }), answer: async () => null, today: () => "2026-01-05" });
    const got = await tools.get_schedule!({ from: "2026-01-05", to: "2026-01-05" }, { now: new Date() } as never);
    expect(JSON.stringify(got)).not.toContain("Clinic visit");
    // Nor by any other of its lookups: a search says nothing of it and the record does not open.
    const found = await tools.search_items!({ query: "clinic visit", include_done: true }, { now: new Date() } as never);
    expect(JSON.stringify(found.data)).not.toMatch(/Clinic visit|event:/);
    const said = planDayUserMessage([{ id: "t1", text: "Clinic forms", category: "a", overdue: false }], d.events, 540, 1020);
    expect(said).not.toContain("Clinic");
    expect(said).toContain("[id: t1] Private Task");
    expect(said).toMatch(/9(:00)? ?AM.* Busy|09:00.* Busy/i);
  });
});

it("keeps a selected private note on device until its area is unlocked", async () => {
  const { runAction } = await import("../notes/aiActions");
  const { findInNote } = await import("../notes/jarvisFound");
  rememberPrivateAreas([{ id: "closed", data: { private: true } } as never]);
  let calls = 0;
  const ai = { available: true, complete: async () => { calls++; return "ok"; } };
  const note = { category: "closed", title: "Private", blocks: [] };
  expect(inPrivateArea({ category: "open", extraCategories: ["closed"] })).toBe(true);
  await expect(runAction(ai as never, "shorten", "Example", note)).rejects.toThrow(/private/i);
  expect(await findInNote(ai, note as never, [], [])).toEqual([]);
  expect(calls).toBe(0);
  rememberPrivateAreas([]);
  expect(await runAction(ai as never, "shorten", "Example", note)).toBe("ok");
});
