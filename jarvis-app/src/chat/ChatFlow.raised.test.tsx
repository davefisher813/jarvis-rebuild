// @vitest-environment jsdom
// AN ASSISTANT COMES IN, AND DAVE IS TOLD (Dave through Alfred, 26 December 2026: "When an agent enters HAiGEN it automatically checks the schedule, reminders, and
// idle or due items, and surfaces what matters", "in the same conversation, under the same rules as the rest of your build (receipts, Undo, no dead ends)").
//
// Both sides, run against one another: the deployed edge function an assistant calls (api/agent.ts), and the real conversation over his real services. Only the
// database behind them is stood in for, and it holds the same records his phone does.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { asked, at, drawn, earlier, fresh, held, open, reopen, s, say, tap, thread, thumb, wait, Watched, WAYS, words, writes, type Way } from "./battery.test.kit";
import { Store } from "@core";
import { IDEA_WAITS } from "./useIdeas";
import type { Ask } from "./ask";
import { standIn, type StandIn } from "../intake/standin.test.kit";
import { isGone } from "../intake/ownerSide";
import { viewOf } from "../tasks/reminders";
import door from "../../api/agent";

const was = { ...IDEA_WAITS };
beforeEach(() => {
  Object.assign(IDEA_WAITS, { talk: 250, arrival: 60, gone: 30 * 60_000, again: 120 });
  vi.stubEnv("SUPABASE_URL", "https://db.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key-for-tests");
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(() => { Object.assign(IDEA_WAITS, was); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

let db: StandIn, store: Store;
const card = () => document.querySelector<HTMLElement>(".ask-card");
const buttons = () => [...(card()?.querySelectorAll("button") ?? [])].map((b) => b.textContent);
const asks = async () => (await held(store, "chat_message")).flatMap((m) => { const a = (m.data as { provenance?: { ask?: Ask } }).provenance?.ask; return a ? [a] : []; });
const raised = () => [...db.findings.values()].filter((f) => f.disposition === "raised" && !f.dismissed).map((f) => f.key).sort();
/** What of it is still in front of him: the server's list, without what he has settled and could still take back. */
const his = () => [...db.findings.values()].filter((f) => f.disposition === "raised" && !f.dismissed && !isGone(f)).map((f) => f.key).sort();
const away = async () => { for (const v of ["hidden", "visible"]) await act(async () => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); }); };
/** What the server holds is what his phone holds, record for record, with its own time on it. */
const mirror = async () => {
  for (const [type, kind] of [["task", "task"], ["event", "event"], ["waiting_record", "waiting"]] as const)
    for (const r of await held(store, type)) if (!db.recs.has(r.id)) db.put(kind, r.data as Record<string, unknown>, 30, r.id);
};
type Body = Record<string, unknown> & { intake?: { first: { key: string; rev: string; title: string; why: string }[]; piles: { key: string; rev: string; say: string }[] } };
const call = async (method: string, params: unknown = {}, as = 0): Promise<Body> => {
  const res = await door(new Request("https://app.example/api/agent", { method: "POST", headers: { authorization: `Bearer ${db.seats[as]!.token}`, "content-type": "application/json" }, body: JSON.stringify({ protocol_version: 1, method, params }) }));
  return (await res.json()) as Body;
};
/** He comes back to a conversation that went quiet yesterday, with his own things in it and nothing the app would say by itself. */
let visit = 0;
const back = async (way: Way, put: () => Promise<void>) => {
  // Two assistants who have not been in before: this server remembers the ones of the last test.
  const id = (n: number) => `60000000-0000-4000-8000-${String(++visit * 10 + n).padStart(12, "0")}`;
  db = standIn({ seats: [{ id: id(0), name: "Dot", token: "jarvis_agent_" + "d".repeat(43) }, { id: id(1), name: "Claude", token: "jarvis_agent_" + "c".repeat(43) }] });
  vi.stubGlobal("fetch", db.fetch);
  store = new Store(new Watched());
  await open(way, { main: true, store, seed: false, room: { client: db.client } });
  // Somebody with a list of his own already: a brand new account is asked for its first thing, and nothing else (firstWin.ts).
  await act(async () => { await s.tasks.createTask("Buy Milk"); await put(); });
  await earlier([["user", "good night", 900], ["jarvis", "Good night", 899]]);
  await mirror();
};
const rings = async () => (await s.tasks.listTasks()).filter((t) => t.data.reminder);
const old = async (text: string, on: string) => (await s.tasks.createReminder(text, { time: "09:00", repeat: { kind: "once" }, startDate: on } as never))!;
const PILE = async () => { for (const [t, d] of [["Call Mom", "2026-12-12"], ["Pay the Ref", "2026-12-14"], ["Book the Bus", "2026-12-16"], ["Order Balls", "2026-12-18"]] as const) await old(t, d); };

describe("from an assistant coming in to the thing being settled", () => {
  for (const way of WAYS) it(`old reminders: found on the way in, raised in one answer, one card with one tap to settle them, and an Undo (${way})`, async () => {
    await back(way, PILE);
    // It only asked for the board. What matters came first.
    const pile = (await call("board")).intake!.piles[0]!;
    expect(pile.say).toBe("4 Old Reminders, Their Day Gone, Never Done");
    expect(await call("intake.answer", { key: pile.key, rev: pile.rev, disposition: "raised", reason: "Nobody has touched these in over a week" })).toMatchObject({ ok: true });
    expect(raised()).toHaveLength(4);
    await reopen(); fresh();
    await wait(500);
    expect(words(card()!)).toMatch(/^From Dot You Have 4 Old Reminders Call Mom Pay the Ref Book the Bus Order Balls \u201cNobody has touched these in over a week\u201d/);
    expect(buttons()).toEqual(["Mark Them Done", "Delete Them", "Not Now"]);
    // Nothing of his was changed to say it, and nobody asked the AI.
    expect(writes()).toEqual([]);
    expect(asked()).toBe(0);
    await tap("Mark Them Done");
    await wait(80);
    expect(thread()).toMatch(/Done: 4 Reminders Call Mom Pay the Ref Book the Bus Order Balls/);
    expect((await rings()).map((t) => t.data.reminder!.lastDone)).toEqual(Array(4).fill("2026-12-26"));
    // Settled: it is off the list in Needs You too. Nothing on the server brings one back, so it is told when there is no Undo left to take.
    expect(his()).toEqual([]);
    expect(raised()).toHaveLength(4);
    await thumb(); await tap("Undo");
    expect((await rings()).map((t) => t.data.reminder!.lastDone ?? null)).toEqual(Array(4).fill(null));
    expect(his()).toHaveLength(4);
    // Taken back and gone away from: they are his to settle, and nobody was told anything.
    await away();
    expect(raised()).toHaveLength(4);
  });

  it("settled and gone away from: the server knows, and a late Undo is news to whoever looks at his day next", async () => {
    await back("off", PILE);
    const pile = (await call("board")).intake!.piles[0]!;
    await call("intake.answer", { key: pile.key, rev: pile.rev, disposition: "raised" });
    await reopen(); fresh();
    await wait(500);
    await tap("Mark Them Done");
    await wait(80);
    await away();
    expect(raised()).toEqual([]);
    await thumb(); await tap("Undo");
    expect((await rings()).map((t) => t.data.reminder!.lastDone ?? null)).toEqual(Array(4).fill(null));
    for (const t of await rings()) db.put("task", t.data as unknown as Record<string, unknown>, 0, t.id);
    const again = (await call("intake", {}, 1)) as unknown as { intake: { blocks: { late_due: { piles?: { say: string }[] } } } };
    expect(JSON.stringify(again)).toContain("4 Old Reminders, Their Day Gone, Never Done");
  });

  it("deleting them has its own yes, and calls them reminders", async () => {
    await back("on", PILE);
    const pile = (await call("board")).intake!.piles[0]!;
    await call("intake.answer", { key: pile.key, rev: pile.rev, disposition: "raised" });
    await reopen(); fresh();
    await wait(500);
    expect(words(card()!)).toMatch(/^From Dot You Have 4 Old Reminders Call Mom Pay the Ref Book the Bus Order Balls The Oldest Was for Sat, Dec 12 /);
    await tap("Delete Them");
    await wait(80);
    expect(words(card()!)).toMatch(/^Delete 4 Reminders\? /);
    expect(writes()).toEqual([]);
    expect(raised()).toHaveLength(4);
    await thumb(); await tap("Delete 4 Reminders");
    await wait(80);
    expect(await rings()).toEqual([]);
    expect(thread()).toMatch(/Deleted 4 Reminders/);
    await tap("Undo");
    expect(await rings()).toHaveLength(4);
    expect(thread()).toMatch(/4 Reminders Back/);
  });

  it("thrown away for good, they leave the server's list too, once a list that is only slow is ruled out", async () => {
    await back("on", PILE);
    const pile = (await call("board")).intake!.piles[0]!;
    await call("intake.answer", { key: pile.key, rev: pile.rev, disposition: "raised" });
    await act(async () => { for (const t of await rings()) await s.tasks.deleteTask(t.id); });
    await reopen(); fresh();
    await wait(400);
    expect(card()).toBeNull();
    expect(raised()).toHaveLength(4);
    at("2026-12-26T19:00:00");
    await wait(400);
    expect(raised()).toEqual([]);
  });
});

/** One of his, flagged by the first assistant to come in, with a reason if it gave one. */
const flag = async (title: RegExp, reason?: string) => {
  const got = await call("intake"), found = (got.intake ?? got) as unknown as { blocks: Record<string, { findings?: { key: string; rev: string; title: string }[] }> };
  const f = Object.values(found.blocks).flatMap((b) => b.findings ?? []).find((x) => title.test(x.title))!;
  await call("intake.answer", { key: f.key, rev: f.rev, disposition: "raised", ...(reason ? { reason } : {}) });
  return f;
};
const ev = (title: string, date: string, start: string, end: string) => s.schedule.createEvent(title, { date, start, end } as never);

describe("every other way it can go", () => {
  it("two things at once tomorrow: the repair has its own yes, being his calendar, then its receipt and its Undo, and it is off the list", async () => {
    await back("on", async () => { await ev("Interview", "2026-12-27", "10:00", "11:00"); await ev("Dentist", "2026-12-27", "10:30", "11:30"); });
    await flag(/Interview/, "You cannot be at both");
    await reopen(); fresh();
    await wait(500);
    expect(words(card()!)).toMatch(/^From Dot (Interview Runs Into Dentist|Dentist Runs Into Interview) Tomorrow \u00b7 10:(00|30) AM and 10:(00|30) AM They Overlap by 30 Min \u201cYou cannot be at both\u201d Move It to /);
    await tap(/^Move It to /);
    await wait(100);
    expect(writes()).toEqual([]);
    expect(words(card()!)).toMatch(/^Move /);
    await thumb();
    await act(async () => { fireEvent.click(card()!.querySelectorAll("button")[0]!); });
    await wait(100);
    expect(writes()).toHaveLength(1);
    await wait(500);
    expect(raised()).toEqual([]);
    await tap("Undo");
    expect((await s.schedule.listEvents()).map((e) => e.data.start).sort()).toEqual(["10:00", "10:30"]);
  });

  it("\u201cGot It\u201d under what is on tomorrow: heard, off the list, and nothing changed", async () => {
    await back("on", async () => { await ev("Team Bus", "2026-12-27", "09:00", "10:00"); });
    await flag(/Team Bus/, "Leave early, the lot fills up");
    await reopen(); fresh();
    await wait(500);
    expect(words(card()!)).toMatch(/^From Dot Team Bus Is Tomorrow at 9:00 AM \u201cLeave early, the lot fills up\u201d Got It Show Me Tomorrow Not Now$/);
    await tap("Got It");
    await wait(80);
    expect(thread()).toMatch(/Team Bus Is Tomorrow at 9:00 AM Got It/);
    expect(raised()).toEqual([]);
    expect(writes()).toEqual([]);
  });

  it("not now: it stays in Needs You, and is not put to him again the same day or the next", async () => {
    await back("on", PILE);
    await flag(/Call Mom/);
    await reopen(); fresh();
    await wait(500);
    expect(words(card()!)).toMatch(/^From Dot Call Mom Was for Sat, Dec 12 It Was Never Marked Done Mark It Done Remind Me Tonight, 7:00 PM Not Now$/);
    await tap("Not Now");
    expect(thread()).toMatch(/Call Mom Was for Sat, Dec 12 Left for Now \u00b7 Still in Needs You/);
    expect(raised()).toHaveLength(1);
    at("2026-12-27T17:45:00");
    await wait(500);
    expect((await asks()).filter((a) => a.idea?.kind === "raised")).toHaveLength(1);
    expect(raised()).toHaveLength(1);
  });

  it("one that is still worth doing goes off again tonight, and one that is not is deleted by his words, on a card of its own", async () => {
    await back("on", PILE);
    await flag(/Call Mom/);
    await reopen();
    await wait(500);
    fresh();
    await tap("Remind Me Tonight, 7:00 PM");
    expect(writes()).toEqual(["~ task Call Mom"]);
    expect((await rings()).find((t) => t.data.text === "Call Mom")!.data.reminder).toMatchObject({ time: "19:00", startDate: "2026-12-26" });
    expect(thread()).toMatch(/Call Mom.*7:00 PM.*Undo/);
    expect(his()).toEqual([]);
    await away();
    expect(raised()).toEqual([]);

    await back("on", PILE);
    await flag(/Call Mom/);
    await reopen();
    await wait(500);
    fresh();
    expect(await say("delete it")).toMatch(/Delete This Reminder\? Call Mom/);
    expect(writes()).toEqual([]);
    await tap("Delete Reminder");
    expect((await rings()).some((t) => t.data.text === "Call Mom")).toBe(false);
  });

  it("one with no time, and one that is off: the time he taps is the time it goes off", async () => {
    await back("on", async () => { await s.tasks.createReminder("Call the Dentist", { time: "", scheduleKind: "unscheduled", repeat: { kind: "daily" } } as never); });
    await flag(/Dentist/);
    await reopen();
    await wait(500);
    expect(words(card()!)).toMatch(/^From Dot Call the Dentist Has No Time Set It Will Not Go Off Without One Remind Me Tonight, 7:00 PM Delete It Not Now$/);
    await tap("Remind Me Tonight, 7:00 PM");
    const r = (await rings()).find((t) => t.data.text === "Call the Dentist")!;
    expect(viewOf(r, "2026-12-26", "17:45")).toMatchObject({ time: "19:00", unscheduled: false, missed: false });
    expect(await say("undo")).not.toMatch(/Nothing/);
    expect(viewOf((await rings()).find((t) => t.data.text === "Call the Dentist")!, "2026-12-26", "17:45")).toMatchObject({ unscheduled: true });
  });

  it("done some other way while the card is up: it says so, and it is off the list", async () => {
    await back("on", PILE);
    await flag(/Call Mom/);
    await reopen();
    await wait(500);
    await act(async () => { await s.tasks.completeTask((await s.tasks.listTasks()).find((t) => t.data.text === "Call Mom")!.id); });
    await wait(500);
    expect(card()).toBeNull();
    expect(thread()).toMatch(/Call Mom Was for Sat, Dec 12 No Longer Needed/);
    await wait(500);
    expect(raised()).toEqual([]);
  });

  it("never while he is typing, and never over a card he has not answered", async () => {
    await back("on", PILE);
    await flag(/Call Mom/);
    await reopen();
    const box = screen.getByRole("textbox");
    await act(async () => { fireEvent.change(box, { target: { value: "I need to" } }); });
    await wait(500);
    expect(card()).toBeNull();
    await act(async () => { fireEvent.change(box, { target: { value: "" } }); });
    await say("delete call mom");
    await wait(500);
    expect((await asks()).filter((a) => a.kind === "suggestion")).toHaveLength(0);
  });

  it("the same thing found by two of them is one card, from the one who had it first", async () => {
    await back("on", PILE);
    const f = await flag(/Call Mom/, "Two weeks old");
    expect(await call("intake.answer", { key: f.key, rev: f.rev, disposition: "raised", reason: "Still open" }, 1)).toMatchObject({ ok: false, held_by: "Dot" });
    await reopen(); fresh();
    await wait(500);
    expect(drawn().filter((e) => /Call Mom Was for/.test(words(e)))).toHaveLength(1);
    expect(words(card()!)).toMatch(/^From Dot .*\u201cTwo weeks old\u201d/);
  });

  it("their list cannot be read: nothing is said, and nothing is taken off it", async () => {
    await back("on", PILE);
    await flag(/Call Mom/);
    db.down.add("intake_digest");
    await reopen();
    await wait(500);
    expect(card()).toBeNull();
    expect(raised()).toHaveLength(1);
  });

  it("only in the conversation the app opens on, and once on two of his screens", async () => {
    await back("on", PILE);
    await flag(/Call Mom/);
    await reopen();
    await wait(300);
    expect((await asks()).filter((a) => a.idea?.kind === "raised")).toHaveLength(1);
    await reopen();
    await wait(400);
    expect((await asks()).filter((a) => a.idea?.kind === "raised")).toHaveLength(1);
  });
});
