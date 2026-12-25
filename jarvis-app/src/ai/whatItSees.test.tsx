// @vitest-environment jsdom
// WHAT IT SEES (Settings B, Dave 25 December 2026): "a switch that says what the AI may read must really stop that reading". One of each of
// his things is put into a real store, one kind is closed, and the whole prompt is searched for it. Every other kind has to still be there,
// or the switch did more than it says.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useEffect } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import type { Item } from "@core";
import { NotesProvider, useCategories, useGoals, useLedger, useMetrics, useMoney, useNotes, usePeople, useProfile, useProjects, useSchedule, useTasks } from "../data/NotesProvider";
import { todayISO, useAIContext } from "./useAIContext";
import { contextToText, identityToText, voiceToText } from "./context";
import { SEE_KEYS, type AIReads, type SeeKey } from "./aiGate";
import { getAIControl, getAIReads, getKeepLearning, setAIControl, setAIReads, setKeepLearning } from "./levelStore";
import { closedKinds, forAI, refsOpen, saidForAI } from "./whatItSees";
import { addDays } from "../schedule/calendar";
import { makeReadTools, type ReadDeps } from "../chat/tools/readTools";
import { dispatch, newBudget } from "../chat/tools/dispatcher";
import type { SearchInput } from "../search/search";
import type { ToolCall } from "../chat/tools/wire";

beforeEach(() => localStorage.clear());
afterEach(() => { setAIReads(undefined); setAIControl(undefined); setKeepLearning(undefined); });

// A word only that kind of thing carries.
const MARK: Record<SeeKey, string[]> = {
  tasks: ["Taskword"],
  schedule: ["Eventword", "Rinkword", "Laterword"],
  notes: ["Noteword"],
  email: [],
  money: ["Accountword", "Vendorword", "Moneytask", "Next paycheck"],
  health: ["Sleepword", "Healthtask", "Healthevent"],
};
let n = 0;
async function gathered(aiReads: AIReads | null): Promise<string> {
  let person = "";
  let done = false;
  function Seed() {
    const tasks = useTasks(), schedule = useSchedule(), notes = useNotes(), money = useMoney(), ledger = useLedger(), metrics = useMetrics(), cats = useCategories(), profile = useProfile(), people = usePeople(), goals = useGoals(), projects = useProjects();
    useEffect(() => { void (async () => {
      const today = todayISO();
      const health = (await cats.create("Health", "green" as never))!, cash = (await cats.create("Money", "green" as never))!;
      person = (await people.create({ name: "Marco Personword" } as never)) as unknown as string;
      await tasks.createTask("Taskword one", { due: today, personId: person });
      await tasks.createTask("Healthtask", { category: health });
      await tasks.createTask("Moneytask", { category: cash });
      await schedule.createEvent("Eventword", { date: today, start: "23:30", location: "Rinkword" });
      await schedule.createEvent("Healthevent", { date: today, start: "23:40", category: health });
      await schedule.createEvent("Laterword", { date: addDays(today, 2), start: "09:00" });
      const nid = await notes.createNote("Noteword", "", [{ id: "c", kind: "person", targetId: person, label: "Marco" }] as never);
      expect(nid).toBeTruthy();
      await money.create({ name: "Accountword", balance: 412, kind: "cash" });
      await ledger.addBill({ vendor: "Vendorword", amount: 40 });
      const sleep = (await metrics.createDef({ name: "Sleepword", type: "number", unit: "hours" } as never))!;
      for (let i = 0; i < 6; i++) await metrics.logMetric(sleep, addDays(today, -i), { value: 7 });
      await goals.create({ title: "Goalword", state: "active" } as never);
      await projects.create({ title: "Projectword" } as never);
      await profile.save({ name: "Dave", payday: { amount: 1000, next: addDays(today, 5), freq: "biweekly" }, aiReads: aiReads ?? {} });
      done = true;
    })(); }, []);
    return null;
  }
  const { result, unmount } = renderHook(() => useAIContext(), {
    wrapper: ({ children }) => <NotesProvider userId={`u-sees-${++n}`}><Seed />{children}</NotesProvider>,
  });
  await waitFor(() => expect(done).toBe(true));
  const flat = await result.current();
  const about = await result.current({ personId: person, personName: "Marco Personword" });
  unmount();
  // The object as well as its renderings: a field no renderer prints today could be printed tomorrow.
  return [contextToText(flat), contextToText(about), identityToText(flat), voiceToText(about), JSON.stringify(flat), JSON.stringify(about)].join("\n");
}

describe("the prompt leaves out what he closed, and only that", () => {
  it("with nothing closed, everything is there", async () => {
    const all = await gathered(null);
    for (const w of [...Object.values(MARK).flat(), "Personword", "Goalword", "Projectword"]) expect(all, w).toContain(w);
    expect(all).not.toContain("Not shared with you");
  });
  for (const k of SEE_KEYS.filter((x) => x !== "email")) it(`${k} closed`, async () => {
    const text = await gathered({ [k]: false });
    for (const w of MARK[k]) expect(text, `${w} is still in the prompt`).not.toContain(w);
    // The other kinds are untouched. A task in his health or money area is both, so with tasks closed those go with them.
    const also = k === "tasks" ? ["Healthtask", "Moneytask"] : k === "schedule" ? ["Healthevent"] : [];
    for (const o of SEE_KEYS.filter((x) => x !== k)) for (const w of MARK[o].filter((x) => !also.includes(x))) expect(text, `${w} went too`).toContain(w);
    expect(text).toContain("Personword");
    expect(text).toContain("Goalword");
    // And the model is told, so a list held back is never read as an empty one.
    expect(text).toContain("Not shared with you, by the user's own setting");
  });
  it("everything closed leaves no word of any of them", async () => {
    const text = await gathered(Object.fromEntries(SEE_KEYS.map((k) => [k, false])));
    for (const w of Object.values(MARK).flat()) expect(text).not.toContain(w);
  });
});

describe("the chat's lookups", () => {
  const item = (id: string, data: object) => ({ id, data }) as never;
  const lists = (): SearchInput => ({
    tasks: [item("t", { text: "plumber task", category: "", done: false, due: "2026-10-26" })], events: [item("e", { title: "plumber visit", date: "2026-10-26", start: "09:00", category: "" })],
    notes: [{ id: "n", entityType: "note", data: { title: "plumber note", blocks: [] } } as unknown as Item], people: [], projects: [], accounts: [item("a", { name: "plumber fund", balance: 1, kind: "cash" })], goals: [], categories: [],
  });
  const deps = (): ReadDeps => ({
    searchData: async () => lists(), note: async () => ({ title: "plumber note", text: "secret" }), events: async () => lists().events, tasks: async () => lists().tasks,
    mail: async () => ({ searchThreads: async () => { throw new Error("read"); } }), facts: async () => [], today: () => "2026-10-26", links: false,
    activity: async () => [{ at: "2026-10-26", text: "Saved: plumber task", refs: [{ kind: "task" }] }, { at: "2026-10-26", text: "Saved: plumber visit", refs: [{ kind: "event" }] }],
  });
  const run = async (name: string, input: Record<string, unknown>) =>
    (await dispatch({ id: "toolu_00000001", name: name as ToolCall["name"], input }, { impls: makeReadTools(deps()), ctx: { seen: new Set(["note:n"]), now: new Date("2026-10-26T15:00:00") }, budget: newBudget() })).content;

  it("a search leaves the closed kind out and says it did", async () => {
    setAIReads({ tasks: false, notes: false });
    const out = await run("search_items", { query: "plumber" });
    expect(out).toContain("event:e");
    expect(out).not.toMatch(/task:t|note:n/);
    expect(out).toContain('"notShared":["tasks","notes"]');
  });
  it("a schedule read keeps his tasks out when only tasks are closed, and is refused when both are", async () => {
    setAIReads({ tasks: false });
    const half = await run("get_schedule", { from: "2026-10-26", to: "2026-10-26" });
    expect(half).toContain("plumber visit"); expect(half).not.toContain("plumber task");
    setAIReads({ tasks: false, schedule: false });
    expect(await run("get_schedule", { from: "2026-10-26", to: "2026-10-26" })).toContain("The AI may not read your schedule");
  });
  it("a closed note is not opened and closed email is not searched", async () => {
    setAIReads({ notes: false, email: false });
    const note = await run("read_document", { ref: "note:n" });
    expect(note).toContain("may not read your notes"); expect(note).not.toContain("secret");
    expect(await run("search_email", { query: "plumber" })).toContain("may not read your email");
  });
  it("what the app did for him is his things too", async () => {
    setAIReads({ tasks: false });
    const out = await run("get_activity", { days: 3 });
    expect(out).toContain("plumber visit"); expect(out).not.toContain("plumber task");
  });
});

describe("the smaller doors", () => {
  it("the app's own answers from his records are not sent back with the conversation once anything is closed", () => {
    const thread = [{ data: { text: "how much is left" } }, { data: { text: "$412 left", provenance: { kind: "records" } } }, { data: { text: "Saved: rent", provenance: { kind: "action" } } }, { data: { text: "sure", provenance: { kind: "ai" } } }];
    expect(saidForAI(thread)).toHaveLength(4);
    setAIReads({ money: false });
    expect(saidForAI(thread).map((m) => m.data.text)).toEqual(["how much is left", "sure"]);
  });
  it("a bill that is still a task is money", () => {
    const lists = { tasks: [{ id: "b", data: { text: "Rent", bill: { amount: 5 } } }, { id: "t", data: { text: "Call" } }] };
    expect(forAI(lists, { money: false }).tasks.map((t) => t.id)).toEqual(["t"]);
    expect(refsOpen([{ kind: "bill" }], { money: false })).toBe(false);
    expect(refsOpen([{ kind: "person" }], { money: false })).toBe(true);
    expect(closedKinds({ health: false, tasks: false })).toEqual(["tasks", "health"]);
  });
});

describe("where the switches are kept", () => {
  async function profileOf(id: string) {
    const { result } = renderHook(() => useProfile(), { wrapper: ({ children }) => <NotesProvider userId={id}>{children}</NotesProvider> });
    return result.current;
  }
  it("an account made today starts with Money and Health closed; one that already had a profile keeps what it had", async () => {
    const svc = await profileOf("u-new");
    await svc.save({ name: "New" });
    expect((await svc.get())!.aiReads).toEqual({ money: false, health: false });
    expect(closedKinds()).toEqual(["money", "health"]);
    setAIReads(undefined);
    await svc.save({ aiReads: {} });
    await svc.save({ name: "Old Hand" });
    expect(closedKinds()).toEqual([]);
  });
  it("saving the AI level from a screen that never heard of a closed switch cannot open it", async () => {
    const svc = await profileOf("u-level");
    await svc.save({ name: "D" });
    await svc.save({ aiReads: { email: false }, learning: false });
    await svc.save({ ai: { level: "everything" } });
    expect(getAIControl().level).toBe("everything");
    expect(getAIReads()).toEqual({ email: false });
    expect(getKeepLearning()).toBe(false);
  });
});
