// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import AskLine, { PlanLine, type AskActs, type LineAct } from "./AskLine";
import AskCard from "./AskCard";
import { CARD_MS, keepAct, type Ask, type Job } from "./ask";
import type { ChatMessage } from "./ChatService";
import { addDays, todayISO } from "../schedule/calendar";
import { weekdayShortDate } from "../shared/dateFormat";
import type { ProposalContent } from "./tools/proposals";

// ONE LINE THAT NEEDS HIM, OR DID, IN EVERY STATE IT HAS (Dave's order, 26 December 2026; the team's agreement, 22 December 2026): the exact content,
// whole, on one card with what acts on it inside; one plain row while another card is open; a card that takes no second tap while it is being done; and
// a finished line with its Undo, or with the way to try again. It took the place of ProposalCards (chat box order, 2026-10-24), whose checks live here.

const NOW = Date.now(), D = (n: number) => addDays(todayISO(), n);
const move: ProposalContent = { kind: "update_task", taskId: "t1", title: "Call the plumber", basis: { text: "Call the plumber", due: D(2), done: false, priority: null }, change: { due: D(3) } };
const add: ProposalContent = { kind: "create_task", text: "Call the plumber about the leak under the kitchen sink and the second bathroom", due: D(3), priority: "high", personId: "m1", personName: "Marco" };
const ask = (over: Partial<Ask> = {}, c: ProposalContent = move): Ask => ({ kind: "approval", state: "open", at: NOW, title: "Move this task?", act: keepAct(c), tool: "update_task", ...over });
const msg = (a: Ask, id = "m1", text = "x"): ChatMessage => ({ id, data: { role: "jarvis", text, ts: new Date(NOW).toISOString(), provenance: { kind: "records", ask: a } } }) as unknown as ChatMessage;
const acts = () => ({ yes: vi.fn(), no: vi.fn(), pick: vi.fn(), words: vi.fn(), edit: vi.fn(), open: vi.fn(), retry: vi.fn(), undo: vi.fn(), flip: vi.fn(), show: vi.fn(), undoAll: vi.fn(), allow: vi.fn(), because: vi.fn() }) satisfies AskActs;
const line = (m: ChatMessage, a: LineAct[]) => <div data-testid="line"><span data-user-text>{m.data.text}</span>{a.map((x) => <button key={x.label} type="button" onClick={x.onTap}>{x.label}</button>)}</div>;
function draw(a: Ask, o: { open?: boolean; now?: number; text?: string } = {}) {
  const on = acts(), m = msg(a, "m1", o.text);
  return { on, m, ...render(<AskLine m={m} a={a} open={o.open ?? true} now={o.now ?? NOW} on={on} line={line} />) };
}
const names = () => screen.queryAllByRole("button").map((b) => b.textContent);

describe("the one card open", () => {
  it("shows the change whole, one fact to a line, and offers the change and Not Now", () => {
    const { container } = draw(ask({ title: "Add this task?", tool: "create_task" }, add));
    const card = screen.getByRole("group", { name: "Proposed Change" });
    for (const t of ["Add this task?", "Call the plumber about the leak under the kitchen sink and the second bathroom", weekdayShortDate(D(3)), "High Priority", "About Marco"]) expect(card.textContent).toContain(t);
    expect(within(card).getByRole("button", { name: "Add Task" })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Not Now" })).toBeInTheDocument();
    expect(container.querySelectorAll(".ask-card")).toHaveLength(1);
  });

  it("a tap reports the card as it was drawn, and does nothing else", () => {
    const a = ask(), { on, m } = draw(a);
    fireEvent.click(screen.getByRole("button", { name: "Move Task" }));
    expect(on.yes.mock.calls).toEqual([[m, a]]);
    fireEvent.click(screen.getByRole("button", { name: "Not Now" }));
    expect(on.no.mock.calls).toEqual([[m, a]]);
    for (const k of ["pick", "words", "open", "retry", "undo", "undoAll"] as const) expect(on[k], k).not.toHaveBeenCalled();
  });

  it("keeps to the catalog: the change is the one solid button, the other is words, and no dot is typed into a line", () => {
    const { container } = draw(ask({ title: "Add this task?", tool: "create_task" }, add));
    expect(container.querySelector(".chip")).toBeNull();
    const [act, other] = Array.from(container.querySelectorAll(".ask-card-acts button"));
    expect(act!.className).toBe("btn btn-primary"); expect(other!.className).toBe("ask-card-no");
    for (const b of [act!, other!]) expect(b.textContent).toMatch(/^[A-Z][a-z]*( [A-Z][a-z]*)*$/);
  });

  it("what it runs into is on it before the tap", () => {
    draw(ask({ clash: ["Overlaps Dinner at 6:00 PM"] }));
    expect(screen.getByRole("group").textContent).toContain("Overlaps Dinner at 6:00 PM");
  });

  it("a delete wears its own mark and colour, so it never reads as one more suggestion", () => {
    const { container } = render(<AskCard name="Review" danger lines={["Delete this task?", "Old lineup"]} yes="Delete Task" onNo={() => {}} />);
    expect(container.querySelector(".ask-card-title svg")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Delete Task" }).className).toBe("btn btn-danger");
  });

  it("while it is being done it keeps its place, says so, and takes no second tap", () => {
    const { on } = draw(ask({ state: "running" }), { open: false });
    const b = screen.getByRole("button", { name: "Working…" });
    fireEvent.click(b);
    expect(b).toBeDisabled(); expect(on.yes).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Not Now" })).toBeNull();
  });
});

describe("a card that is not the one open", () => {
  it("is one row that says what it asks, and a tap opens it", () => {
    const a = ask(), { on, m, container } = draw(a, { open: false });
    expect(container.querySelector(".ask-card")).toBeNull();
    expect(container.querySelector(".ask-row")!.textContent).toBe("Move this task?Call the plumber");
    fireEvent.click(screen.getByRole("button"));
    expect(on.open.mock.calls).toEqual([[m, a]]); expect(on.yes).not.toHaveBeenCalled();
  });
  it("one that has stood past its five minutes is a row too: it is drawn again from the record before it can be answered", () => {
    const { on } = draw(ask(), { open: true, now: NOW + CARD_MS + 1 });
    expect(names()).toHaveLength(1);
    fireEvent.click(screen.getByRole("button"));
    expect(on.open).toHaveBeenCalledTimes(1);
  });
  it("a job that waits its turn says Next and takes no tap", () => {
    const { container } = draw(ask({ state: "queued" }), { open: false });
    expect(container.textContent).toBe("Call the plumberNext"); expect(names()).toEqual([]);
  });
});

describe("a question and a choice", () => {
  const options = [{ key: "a", label: "Josh Rudd", say: "text Josh Rudd" }, { key: "b", label: "Josh Miller", say: "text Josh Miller" }, { key: "c", label: "Josh Diaz", say: "text Josh Diaz" }];
  it("two plain ways are two buttons, and Something Else is always there", () => {
    const { on } = draw(ask({ kind: "choice", title: "Which Josh?", options: options.slice(0, 2), act: undefined, tool: undefined }));
    expect(names()).toEqual(expect.arrayContaining(["Josh Rudd", "Josh Miller", "Not Now", "Something Else"]));
    fireEvent.click(screen.getByRole("button", { name: "Josh Miller" }));
    expect(on.pick.mock.calls[0]![2]).toBe("b");
  });
  it("more than two are rows, picked by a tap", () => {
    const { on } = draw(ask({ kind: "choice", title: "Which Josh?", options, act: undefined, tool: undefined }));
    fireEvent.click(screen.getByRole("button", { name: "Josh Diaz" }));
    expect(on.pick.mock.calls[0]![2]).toBe("c");
    fireEvent.click(screen.getByRole("button", { name: "Something Else" }));
    expect(on.words).toHaveBeenCalledTimes(1);
  });
  it("a question is answered in the one box: its card has no field of its own", () => {
    const { on, container } = draw(ask({ kind: "question", title: "What Time?", fill: "dentist Friday at ", act: undefined, tool: undefined }));
    expect(container.querySelector("input, textarea")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Answer" }));
    expect(on.words).toHaveBeenCalledTimes(1);
  });
});

describe("a finished line", () => {
  it("done, it says what was done and carries its Undo", () => {
    const { on, m } = draw(ask({ state: "done", undo: "{}" }), { text: "Moved to Fri: Call the plumber" });
    expect(screen.getByTestId("line").textContent).toContain("Moved to Fri: Call the plumber");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(on.undo.mock.calls).toEqual([[m]]);
  });
  it("part of it not done, the part that is left is tried by itself", () => {
    draw(ask({ state: "done", undo: "{}", rest: keepAct(move) }));
    expect(names()).toEqual(["Try the Rest Again", "Undo"]);
  });
  it("not done, it can be tried again; not known, it is looked at again; refused by his own setting, it opens that setting", () => {
    draw(ask({ state: "failed" })).unmount();
    const { unmount } = draw(ask({ state: "failed" })); expect(names()).toEqual(["Try Again"]); unmount();
    const b = draw(ask({ state: "failed", look: true })); expect(names()).toEqual(["Look Again"]); b.unmount();
    const c = draw(ask({ state: "failed", never: true })); fireEvent.click(screen.getByRole("button", { name: "Open AI Permissions" })); expect(c.on.allow).toHaveBeenCalledTimes(1);
  });
  it("the half of the day he did not say is one tap beside Undo, for a day", () => {
    const a = ask({ state: "done", undo: "{}", flip: { label: "Make It 8:00 AM", act: keepAct(move) } as never });
    const one = draw(a); expect(names()).toEqual(["Undo", "Make It 8:00 AM"]); one.unmount();
    draw(a, { now: NOW + 25 * 3_600_000 }); expect(names()).not.toContain("Make It 8:00 AM");
  });
});

describe("several jobs from one ask", () => {
  const job = (id: string, state: Ask["state"], over: Partial<Ask> = {}): Job => ({ id, ask: ask({ state, plan: { id: "p", n: 0 }, ...over }) }) as unknown as Job;
  function plan(jobs: Job[], texts: string[]) {
    const on = acts(), lines = new Map(jobs.map((j, i) => [j.id, msg(j.ask, j.id, texts[i])]));
    return { on, ...render(<PlanLine m={msg(ask(), "p", "call the plumber, buy milk and email Kim")} plan={{ title: "Call the Plumber, Buy Milk and Email Kim", n: jobs.length }} jobs={jobs} openId={null} now={NOW} on={on} line={line} find={(id) => lines.get(id)} />) };
  }
  it("says how far it is, and every part that did not go through stands open under it", () => {
    plan([job("a", "done", { undo: "{}" }), job("b", "failed"), job("c", "done", { undo: "{}" })], ["Saved: Milk", "Not Saved: Plumber", "Saved: Email Kim"]);
    const group = screen.getByRole("group", { name: "Plan" });
    expect(group.textContent).toContain("2 of 3 Done"); expect(group.textContent).toContain("1 Not Done");
    // The finished ones stand as they are; only the one that failed is tried again.
    expect(names().filter((n) => n === "Try Again")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Undo All 2" })).toBeInTheDocument();
  });
  it("all of it done is one short line each, a tap opens the whole of one with its own Undo, and Undo All takes back every one", () => {
    const { on } = plan([job("a", "done", { undo: "{}" }), job("b", "done", { undo: "{}" })], ["Saved: Milk\nDue Fri", "Saved: Eggs"]);
    expect(screen.getByRole("group", { name: "Plan" }).textContent).toContain("All 2 Done");
    expect(screen.queryByTestId("line")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Saved: Milk/ }));
    fireEvent.click(within(screen.getByTestId("line")).getByRole("button", { name: "Undo" }));
    expect(on.undo).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Undo All 2" }));
    expect(on.undoAll.mock.calls).toEqual([[["a", "b"]]]);
  });
});
