import { describe, expect, it } from "vitest";
import { nameFixed, withLesson } from "./lesson";
import type { ChatMessage } from "./ChatService";
import { keepAct } from "./ask";
import type { ProposalContent } from "./tools/proposals";

// WHAT A FIX OF HIS TEACHES (chat/lesson.ts). Three fixes and nothing else he does, and only his own words teach.
const line = (id: string, text: string): ChatMessage => ({ id, data: { role: "user", text, ts: "2027-01-02T12:00:00.000Z" } });
const made = (id: string, act: ProposalContent, refs: { kind: string; id: string; label: string }[], state: "done" | "undone" = "done"): ChatMessage =>
  ({ id, data: { role: "jarvis", text: "Added", ts: "2027-01-02T12:00:01.000Z", provenance: { kind: "action", refs, ask: { kind: "approval", state, at: 1, title: "Add", act: keepAct(act) } } } });
const task = (raw: string, title: string): ProposalContent => ({ kind: "save", plan: [{ kind: "task", title, write: { raw } }] });
const toArea = (id: string, title: string, name = "Work"): ProposalContent => ({ kind: "edit", of: "task", items: [{ id, title }], set: { act: "area", area: "a-work", name } });
const told = (msgs: ChatMessage[], known: string[] = []) => ({ own: true, msgs, known, people: [] as string[] });
const taught = (c: ProposalContent) => ("learn" in c ? c.learn : undefined);

describe("a label", () => {
  const msgs = [line("u1", "Order tape for Elite Squad"), made("j1", task("Order tape for Elite Squad", "Order Tape for Elite Squad"), [{ kind: "task", id: "t1", label: "Order Tape for Elite Squad" }])];
  it("the name in the words it was made from goes there from now on", () => {
    expect(taught(withLesson(toArea("t1", "Order Tape for Elite Squad"), told(msgs)))).toMatchObject({ scope: "capture.category", from: "Elite Squad", to: "a-work", says: "Remembered \u00b7 Elite Squad Goes to Work" });
  });
  it("typed small, one of his own names is still the name", () => {
    const small = [line("u1", "order tape for elite squad"), made("j1", task("order tape for elite squad", "Order Tape for Elite Squad"), [{ kind: "task", id: "t1", label: "Order Tape for Elite Squad" }])];
    expect(taught(withLesson(toArea("t1", "Order Tape for Elite Squad"), told(small, ["Elite Squad", "Kim Lee"])))).toMatchObject({ from: "Elite Squad" });
    expect(taught(withLesson(toArea("t1", "Order Tape for Elite Squad"), told(small)))).toBeUndefined();
  });
  it("a thing with no name in it, one made somewhere else, and several at once teach nothing", () => {
    const plain = [line("u1", "buy milk"), made("j1", task("buy milk", "Buy Milk"), [{ kind: "task", id: "t1", label: "Buy Milk" }])];
    expect(taught(withLesson(toArea("t1", "Buy Milk"), told(plain)))).toBeUndefined();
    expect(taught(withLesson(toArea("t9", "Order Tape for Elite Squad"), told(msgs)))).toBeUndefined();
    expect(taught(withLesson({ kind: "edit", of: "task", items: [{ id: "t1", title: "A" }, { id: "t2", title: "B" }], set: { act: "area", area: "a-work", name: "Work" } }, told(msgs)))).toBeUndefined();
  });
  it("and what is not his own words teaches nothing, whatever came with it", () => {
    const c = withLesson(toArea("t1", "Order Tape for Elite Squad"), told(msgs));
    expect(taught(withLesson(c, { ...told(msgs), own: false }))).toBeUndefined();
  });
});

describe("one name for the same name", () => {
  it("is a fix of how it is spelled", () => {
    expect(nameFixed("Call Carrigan about the Field", "Call Kerrigan about the Field")).toEqual({ from: "Carrigan", to: "Kerrigan" });
    expect(taught(withLesson({ kind: "edit", of: "task", items: [{ id: "t1", title: "Call Carrigan" }], set: { act: "rename", to: "Call Kerrigan" } }, told([])))).toMatchObject({ scope: "name.spelling", says: "Remembered \u00b7 Kerrigan, Not Carrigan" });
  });
  it("anything more he changed is not, and neither is another person", () => {
    expect(nameFixed("Call Carrigan about the Field", "Email Kerrigan about the Field")).toBeNull();
    expect(nameFixed("Lunch with Mario", "Lunch with Marco")).toBeNull();
    expect(nameFixed("Call Carrigan about Marko", "Call Kerrigan about Marco")).toBeNull();
    expect(nameFixed("call carrigan", "call kerrigan")).toBeNull();
  });
});

describe("a name put right in the line itself", () => {
  const line = { from: "Carrigan", to: "Kerrigan" };
  it("with words added or taken out beside it, it is still that name", () => {
    expect(nameFixed("Call Carrigan", "Call Kerrigan Today")).toEqual(line);
    expect(nameFixed("call Carrigan tomorrow", "call Kerrigan about the roof tomorrow")).toEqual(line);
    expect(nameFixed("um call Carrigan tomorrow about the roof", "call Kerrigan tomorrow")).toEqual(line);
    expect(nameFixed("call the dentist tomorrow", "call the dentist friday")).toBeNull();
    expect(nameFixed("", "call Kerrigan")).toBeNull();
  });
  it("is kept with the first thing the line makes, and only when the line is his own", () => {
    const made: ProposalContent = { kind: "create_task", text: "Call Kerrigan" };
    expect(taught(withLesson(made, { ...told([]), line }))).toMatchObject({ scope: "name.spelling", from: "Carrigan", to: "Kerrigan", says: "Remembered \u00b7 Kerrigan, Not Carrigan" });
    expect(taught(withLesson(made, { ...told([]), line, own: false }))).toBeUndefined();
    expect(withLesson(made, told([]))).toEqual(made);
  });
  it("a change that has no way back of its own carries nothing", () => {
    const c: ProposalContent = { kind: "draft_message", personId: "p1", name: "Kim", email: "", subject: "", body: "Hi" };
    expect(withLesson(c, { ...told([]), line })).toBe(c);
  });
});
