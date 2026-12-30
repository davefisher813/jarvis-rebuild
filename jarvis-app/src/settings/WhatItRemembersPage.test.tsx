// @vitest-environment jsdom
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useBrainDocs, useBrainMemory, useCategories, useProfile, useRules, useStrands, useTasks } from "../data/NotesProvider";
import { getKeepLearning, setKeepLearning } from "../ai/levelStore";
import { brainMoments } from "../brain/moments";
import { forgetAll, readLearned, type LearnedStores } from "../brain/learned";
import { readSamples, recordCompletion } from "../shared/timeSense";
import WhatItRemembersPage from "./WhatItRemembersPage";

// WHAT IT REMEMBERS (Settings B, Dave 25 December 2026). One list of everything it learned, where each came from, and a start over that asks
// first. B4 (2026-09-04) still holds: a rule keyed on an area's raw id reads as the area's name.
type Svcs = { rules: ReturnType<typeof useRules>; strands: ReturnType<typeof useStrands>; memory: ReturnType<typeof useBrainMemory>; docs: ReturnType<typeof useBrainDocs>; cats: ReturnType<typeof useCategories>; profile: ReturnType<typeof useProfile>; tasks: ReturnType<typeof useTasks> };
let s!: Svcs;
function Grab() { s = { rules: useRules(), strands: useStrands(), memory: useBrainMemory(), docs: useBrainDocs(), cats: useCategories(), profile: useProfile(), tasks: useTasks() }; useEffect(() => {}, []); return null; }
beforeEach(() => localStorage.clear());
afterEach(() => setKeepLearning(undefined));

let n = 0;
async function page(seed: () => Promise<void>) {
  const id = `u-remembers-${++n}`;
  const v = render(<NotesProvider userId={id}><Grab /></NotesProvider>);
  await seed();
  v.rerender(<NotesProvider userId={id}><Grab /><WhatItRemembersPage onBack={() => {}} /></NotesProvider>);
  await waitFor(() => expect(screen.getByText("What It Learned")).toBeInTheDocument());
  return v;
}
const rule = (over: object = {}) => ({ kind: "alias" as const, scope: "capture.category", from: "dentist", to: "Health", evidence: ["a", "b"], createdAt: "2026-12-20T12:00:00Z", ...over });
const four = async () => {
  await s.rules.restore(rule());
  await s.strands.add("No meetings before nine", "routine" as never, "2026-12-03");
  await s.memory.file({ category: "fact", state: "LEARNED", text: "Marco is my brother", source: "note", date: "2026-12-12" } as never);
  await s.docs.save("habits", "2026-12-01: finishes most before noon");
};
const metaOf = (text: string) => screen.getByText(text).closest(".row")!.querySelector(".conn-meta")!.textContent;

describe("What It Remembers", () => {
  it("lists what each of the four stores learned, and where it came from", async () => {
    await page(four);
    fireEvent.click(await screen.findByText("See All 4"));
    expect(metaOf("Dentist Means Health")).toBe("Your Corrections on Dec 20, When You Capture");
    expect(metaOf("Marco Is My Brother")).toBe("From A Note on Dec 12");
    expect(metaOf("No Meetings Before Nine")).toBe("You Said So on Dec 3");
    expect(metaOf("Finishes Most Before Noon")).toBe("You Agreed on Dec 1");
  });

  it("a rule keyed on an area's id reads as the area's name", async () => {
    await page(async () => { const id = await s.cats.create("Elite Squad", "blue"); await s.rules.restore(rule({ from: "Elite Squad", to: id! })); });
    expect(await screen.findByText("Elite Squad Means Elite Squad")).toBeInTheDocument();
  });

  it("one learned ninety days ago waits under Keep or Forget, and keeping it puts it back to work (M3)", async () => {
    await page(async () => { await s.rules.restore(rule({ createdAt: new Date(Date.now() - 91 * 86_400_000).toISOString() })); await s.strands.add("Other", "values", "2026-12-03"); });
    expect(await screen.findByText("Keep or Forget")).toBeInTheDocument();
    expect(await s.rules.resolve("capture.category", "dentist")).toBeNull();
    fireEvent.click(screen.getByText("Dentist Means Health"));
    fireEvent.click(screen.getByRole("button", { name: "Keep It" }));
    await waitFor(() => expect(screen.queryByText("Keep or Forget")).toBeNull());
    expect(await s.rules.resolve("capture.category", "dentist")).not.toBeNull();
  });

  it("fixes one, in the store it came from", async () => {
    await page(async () => { await s.memory.file({ category: "fact", state: "LEARNED", text: "Marco is my brother", source: "note" } as never); });
    fireEvent.click(await screen.findByText("Marco Is My Brother"));
    fireEvent.click(screen.getByRole("button", { name: "Fix It" }));
    fireEvent.change(screen.getByLabelText("What it should remember"), { target: { value: "Marco is my cousin" } });
    fireEvent.click(screen.getByRole("button", { name: /Save|Done/ }));
    expect(await screen.findByText("Marco Is My Cousin")).toBeInTheDocument();
    expect((await s.memory.list()).map((r) => r.data.text)).toEqual(["Marco is my cousin"]);
  });

  it("forgets one, and only one", async () => {
    await page(four);
    fireEvent.click(await screen.findByText("Dentist Means Health"));
    fireEvent.click(screen.getByRole("button", { name: "Forget It" }));
    await waitFor(async () => expect(await s.rules.list()).toHaveLength(0));
    expect(await s.strands.list()).toHaveLength(1);
    expect(await s.memory.list()).toHaveLength(1);
  });

  it("Forget Everything asks first: the tap alone forgets nothing, and Cancel forgets nothing", async () => {
    await page(four);
    fireEvent.click(await screen.findByText("Forget Everything It Learned"));
    const sheet = (await screen.findByText("Forget It All?")).closest<HTMLElement>(".form-sheet")!;
    expect(within(sheet).getByText("Forget It All?")).toBeInTheDocument();
    for (const t of ["Dentist Means Health", "Marco Is My Brother", "No Meetings Before Nine", "Finishes Most Before Noon"]) expect(within(sheet).getByText(t)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    expect([(await s.rules.list()).length, (await s.strands.list()).length, (await s.memory.list()).length]).toEqual([1, 1, 1]);
    expect(await s.docs.get("habits")).toContain("before noon");
  });

  it("then forgets all four, but for what he turned on to keep, and touches nothing that is not learned", async () => {
    await page(async () => { await four(); await s.tasks.createTask("Call the bank"); await s.rules.recordCorrection("alias", "capture.category", "gym", "Health", "x"); });
    fireEvent.click(await screen.findByText("Forget Everything It Learned"));
    const sheet = (await screen.findByText("Forget It All?")).closest<HTMLElement>(".form-sheet")!;
    fireEvent.click(within(sheet).getByLabelText("Keep Marco Is My Brother"));
    fireEvent.click(within(sheet).getByRole("button", { name: "Forget" }));
    await waitFor(async () => expect([(await s.rules.list()).length, (await s.strands.list()).length]).toEqual([0, 0]));
    await waitFor(async () => expect(await s.docs.get("habits")).toBe(""));
    expect((await s.memory.list()).map((r) => r.data.text)).toEqual(["Marco is my brother"]);
    expect((await s.profile.get())?.pendingCorrections).toEqual({});
    expect((await s.tasks.listTasks()).map((t) => t.data.text)).toEqual(["Call the bank"]);
  });

  it("Keep Learning off keeps what it has and adds nothing, from a correction or from watching", async () => {
    await page(four);
    fireEvent.click(await screen.findByLabelText("Keep Learning"));
    await waitFor(async () => expect((await s.profile.get())?.learning).toBe(false));
    expect(getKeepLearning()).toBe(false);
    const day = 86_400_000, t0 = Date.now();
    await s.rules.recordCorrection("alias", "capture.category", "gym", "Health", "one", t0 - day);
    expect(await s.rules.recordCorrection("alias", "capture.category", "gym", "Health", "two", t0)).toBeNull();
    expect((await s.profile.get())?.pendingCorrections ?? {}).toEqual({});
    expect(brainMoments([], [])).toEqual([]);
    expect(await s.rules.list()).toHaveLength(1);
    // What it has still works, and one he contradicts still goes.
    await s.rules.recordCorrection("alias", "capture.category", "dentist", "Family", "no");
    expect(await s.rules.list()).toHaveLength(0);
    fireEvent.click(screen.getByLabelText("Keep Learning"));
    await waitFor(async () => expect((await s.profile.get())?.learning).toBe(true));
    await s.rules.recordCorrection("alias", "capture.category", "gym", "Health", "one", t0 - day);
    expect(await s.rules.recordCorrection("alias", "capture.category", "gym", "Health", "two", t0)).not.toBeNull();
  });
});

describe("the way back from Forget Everything", () => {
  it("one store that will not take its thing back never keeps the rest away, and a habit he wrote since stays", async () => {
    render(<NotesProvider userId="u-remembers-back"><Grab /></NotesProvider>);
    await four();
    const stores = { rules: s.rules, strands: s.strands, memory: s.memory, docs: s.docs } as unknown as LearnedStores;
    const { left, back } = await forgetAll(stores, await readLearned(stores, (v) => v), new Set());
    expect(left).toBe(0);
    expect(await readLearned(stores, (v) => v)).toEqual([]);
    await s.docs!.save("habits", "2026-12-25: walks at lunch");
    vi.spyOn(s.rules, "restore").mockRejectedValueOnce(new Error("offline"));
    await expect(back()).rejects.toThrow("1 not put back");
    expect((await readLearned(stores, (v) => v)).map((t) => t.kind).sort()).toEqual(["habit", "habit", "memory", "strand"]);
    expect(await s.docs!.get("habits")).toContain("walks at lunch");
  });
  it("the hours he finishes things are not kept while learning is off", () => {
    recordCompletion("x"); setKeepLearning(false); recordCompletion("y");
    expect(readSamples().map((x) => x.cat)).toEqual(["x"]);
  });
});
