// @vitest-environment jsdom
// BEFORE HE ASKS (item 11 of Dave's order, 26 December 2026: "Suggestions from his real data (late tasks, bills coming up, clashes, patterns), one at a time, at a
// sensible moment, each with its reason, and a memory of what he waved off."). The real conversation, his real services, the battery's fixed night: the report
// was due three days ago, Marco's waiver was to be chased two days ago, and the electric bill is due in three days.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { asked, earlier, fresh, held, open, reopen, s, say, secondScreen, tap, thread, thumb, wait, Watched, WAYS, writes } from "./battery.test.kit";
import { Store } from "@core";
import { IDEA_WAITS } from "./useIdeas";
import { readMemory } from "../suggest/behaviour";
import type { Ask } from "./ask";

const was = { ...IDEA_WAITS };
beforeEach(() => { Object.assign(IDEA_WAITS, { talk: 250, arrival: 60, gone: 30 * 60_000, again: 120 }); });
afterEach(() => { Object.assign(IDEA_WAITS, was); });

const card = () => document.querySelector<HTMLElement>(".ask-card");
const buttons = () => [...(card()?.querySelectorAll("button") ?? [])].map((b) => b.textContent);
const asks = async (store: Store) => (await held(store, "chat_message")).flatMap((m) => { const a = (m.data as { provenance?: { ask?: Ask } }).provenance?.ask; return a ? [a] : []; });
/** He comes back to a conversation that went quiet yesterday. */
const back = async (way: Parameters<typeof open>[0] = "on", o: Omit<NonNullable<Parameters<typeof open>[1]>, "store"> = {}) => {
  const store = new Store(new Watched());
  await open(way, { main: true, store, ...o });
  await earlier([["user", "good night", 900], ["jarvis", "Good night", 899]]);
  await reopen();
  fresh();
  return store;
};
const report = async () => (await s.tasks.listTasks()).find((t) => /Monthly Report/.test(t.data.text))!;

describe("one thing worth settling, at a quiet moment", () => {
  for (const way of WAYS) it(`says what, and why now, and does it with one tap (${way})`, async () => {
    await back(way);
    await wait(500);
    expect(card()?.textContent).toMatch(/Finish the Monthly Report Is 3 Days Late[\s\S]*It Was Due Wed, Dec 23/);
    expect(buttons()).toEqual(["Move It to Today", "It’s Done", "Not Now"]);
    // It is one card, nothing was changed to say it, and nobody asked the AI.
    expect(document.querySelectorAll(".ask-card, .ask-row")).toHaveLength(1);
    expect(writes()).toEqual([]);
    expect(asked()).toBe(0);
    await tap("Move It to Today");
    await wait(80);
    expect((await report()).data.due).toBe("2026-12-26");
    expect(thread()).toMatch(/Moved to [\s\S]*Finish the Monthly Report/);
    await thumb(); await tap("Undo");
    expect((await report()).data.due).toBe("2026-12-23");
  });

  it("never while he is typing, and it is there when he stops", async () => {
    await back();
    const box = screen.getByRole("textbox");
    await act(async () => { fireEvent.change(box, { target: { value: "I need to" } }); });
    await wait(500);
    expect(card()).toBeNull();
    await act(async () => { fireEvent.change(box, { target: { value: "" } }); });
    await wait(500);
    expect(card()).not.toBeNull();
  });

  it("said something else, it folds to one row, and no second one comes up over it", async () => {
    const store = await back();
    await wait(500);
    expect(card()).not.toBeNull();
    await say("buy stamps for the invites");
    await wait(700);
    expect(card()).toBeNull();
    expect(document.querySelectorAll(".ask-row")).toHaveLength(1);
    expect((await asks(store)).filter((a) => a.kind === "suggestion")).toHaveLength(1);
  });

  it("done some other way, it says it is not needed and asks for nothing", async () => {
    await back();
    await wait(500);
    const id = (await report()).id;
    await act(async () => { await s.tasks.completeTask(id); });
    await wait(500);
    expect(card()).toBeNull();
    expect(thread()).toMatch(/Finish the Monthly Report Is 3 Days Late No Longer Needed/);
  });

  it("only in the conversation the app opens on", async () => {
    await open("on");
    await earlier([["user", "good night", 900], ["jarvis", "Good night", 899]]);
    await reopen();
    await wait(500);
    expect(card()).toBeNull();
  });

  it("two screens of his say it once", async () => {
    const store = await back();
    secondScreen(store);
    await wait(700);
    expect((await asks(store)).filter((a) => a.kind === "suggestion")).toHaveLength(1);
  });
});

describe("waved off, and why", () => {
  it("not now is one tap, and the reason is there if he wants to give it", async () => {
    const store = await back();
    await wait(500);
    await tap("Not Now");
    expect(thread()).toMatch(/Is 3 Days Late Left for Now/);
    let [a] = await asks(store);
    expect(a).toMatchObject({ state: "declined", idea: { kind: "late", why: "later", until: "2026-12-29" } });
    // Nothing else comes up in its place, and the task is where it was.
    await wait(500);
    expect(card()).toBeNull();
    expect((await report()).data.due).toBe("2026-12-23");
    await tap("It’s Fine as It Is");
    [a] = await asks(store);
    expect(a).toMatchObject({ idea: { why: "fine", until: "2027-01-25" } });
    expect(thread()).toMatch(/Is 3 Days Late Fine as It Is/);
  });

  it("stop this kind stops it everywhere, and one tap brings it back", async () => {
    await back();
    await wait(500);
    await tap("Not Now"); await thumb();
    await tap("Stop Suggesting This Kind");
    expect(thread()).toMatch(/No More Suggestions About Late Tasks/);
    const key = Object.keys(localStorage).find((k) => k.includes("suggest.v1:"))!;
    expect(readMemory(key.split("suggest.v1:")[1]!).stopped).toEqual(["late"]);
    await thumb(); await tap("Suggest These Again");
    expect(readMemory(key.split("suggest.v1:")[1]!).stopped).toEqual([]);
  });

  it("no in his own words is a no to it", async () => {
    const store = await back();
    await wait(500);
    await say("not now");
    expect((await asks(store))[0]).toMatchObject({ state: "declined", idea: { why: "later" } });
  });
});

describe("a tap on one is never a yes to more than it says", () => {
  it("words to somebody open their own card, and nothing is sent or changed", async () => {
    const store = await back("on", { seed: {} });
    await act(async () => { await s.tasks.completeTask((await report()).id); });
    await wait(500);
    expect(card()?.textContent).toMatch(/Still Waiting on Marco Diaz for the Signed Waiver[\s\S]*Follow Up Was Due Thu, Dec 24/);
    await tap("Write a Text to Marco");
    await wait(120);
    expect(card()?.textContent).toMatch(/Text Marco Diaz\?[\s\S]*checking in on the signed waiver/);
    const all = await asks(store);
    expect(all.map((a) => [a.kind, a.state])).toEqual([["suggestion", "done"], ["approval", "open"]]);
    expect(writes().filter((w) => !/task/.test(w))).toEqual([]);
  });
});
