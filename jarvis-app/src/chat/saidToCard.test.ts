import { describe, expect, it } from "vitest";
import { answerAndMore, saidToCard } from "./saidToCard";
import { keepAct, type Ask } from "./ask";
import type { ProposalContent } from "./tools/proposals";

const base = { state: "open" as const, at: 0, lines: [] };
const act = (c: unknown) => keepAct(c as ProposalContent);
const del: Ask = { ...base, kind: "approval", title: "Delete This Task?", yes: "Delete Task", danger: true, act: act({ kind: "delete_tasks", tasks: [{ id: "t1", was: { title: "Buy milk" } }] }) };
const cancel: Ask = { ...base, kind: "approval", title: "Cancel Dinner with Marco?", act: act({ kind: "cancel_events", verb: "cancel", events: [] }) };
const text: Ask = { ...base, kind: "approval", title: "Text Marco Diaz?", act: act({ kind: "draft_message", personId: "p1", name: "Marco Diaz", email: null, subject: "", body: "I'm late." }) };
const repeat: Ask = { ...base, kind: "choice", title: "Just This One or Every One?", options: [{ key: "one", label: "Just This One" }, { key: "all", label: "Every One" }] };
const josh: Ask = { ...base, kind: "choice", title: "Which One?", options: [{ key: "a", label: "Josh Miller" }, { key: "b", label: "Josh Rudd" }] };
const whose: Ask = { ...base, kind: "choice", title: "Order More Baseballs", options: [{ key: "team", label: "Hand It to the Team" }, { key: "task", label: "Add to My Tasks" }] };
const idea: Ask = { ...base, kind: "suggestion", title: "Rent Is Due Tomorrow", why: "It Is Not Marked Paid", options: [{ key: "remind", label: "Remind Me Tomorrow, 8:00 AM" }, { key: "paid", label: "It’s Paid" }] };

describe("a plain answer to the card that is up", () => {
  it.each(["yes", "yeah", "yep", "sure", "ok", "do it", "go ahead", "Yes.", "yes please", "delete it", "ok delete it", "yes delete that task", "approve", "that's right"])("yes: %s", (s) => { expect(saidToCard(del, s)).toEqual({ yes: true }); });
  it.each(["no", "nope", "nah", "not now", "not right now", "later", "never mind", "leave it", "no thanks", "nah leave it", "I'm good", "keep them", "leave them", "leave them alone", "don't do that", "no don't delete them", "I changed my mind", "nah never mind"])("no: %s", (s) => { expect(saidToCard(del, s)).toEqual({ no: true }); });
  it.each(["hold on", "wait", "one sec", "let me think", "not sure", "give me a minute"])("not yet: %s", (s) => { expect(saidToCard(del, s)).toEqual({ wait: true }); });
  it("\"cancel\", over a card that asks to cancel something, could be either", () => { expect(saidToCard(cancel, "cancel")).toEqual({ which: true }); expect(saidToCard(cancel, "cancel it")).toEqual({ yes: true }); });
});

describe("one of a choice, by its name, its place or what it means", () => {
  it.each([["just this one", "one"], ["this one", "one"], ["only tomorrow", "one"], ["every one", "all"], ["all of them", "all"], ["from now on", "all"], ["the first one", "one"]])("a repeat: %s", (s, key) => { expect(saidToCard(repeat, s)).toEqual({ pick: key }); });
  it.each([["Josh Rudd", "b"], ["rudd", "b"], ["the second one", "b"], ["miller", "a"], ["the first", "a"]])("a person: %s", (s, key) => { expect(saidToCard(josh, s)).toEqual({ pick: key }); });
  it.each([["I'll do it", "task"], ["put it on my list", "task"], ["me", "task"], ["you do it", "team"], ["let Alfred handle it", "team"], ["have the team do it", "team"], ["the team", "team"]])("whose it is: %s", (s, key) => { expect(saidToCard(whose, s)).toEqual({ pick: key }); });
  it("a yes to two things picks neither, and two of one name are not told apart by it", () => { expect(saidToCard(repeat, "yes")).toEqual({ which: true }); expect(saidToCard(josh, "josh")).toBeNull(); });
});

describe("a suggestion", () => {
  it.each([["not now", { no: true }], ["it's fine", { why: "fine" }], ["I know about that", { why: "fine" }], ["stop suggesting this", { why: "stop" }], ["don't remind me about this", { why: "stop" }], ["yes", { yes: true }]])("%s", (s, want) => { expect(saidToCard(idea, s)).toEqual(want); });
});

describe("what is not an answer is said for itself", () => {
  it.each(["buy eggs", "yes I have practice at 5", "what's on tomorrow", "no school Friday", "delete the plumber task", "text Kim", "no\nmilk\neggs"])("%s", (s) => { expect(saidToCard(del, s)).toBeNull(); });
  it("a very long line never is", () => { expect(saidToCard(del, "yes " + "and ".repeat(40))).toBeNull(); });
});

describe("an answer with more behind it", () => {
  it.each(["Whoa whoa whoa wait no don't do that don't get rid of those I was just talking out loud all my stuff stays right where it is", "Oh man that about gave me a heart attack I didn't mean it please keep my whole list", "My tasks I still need every one of them so leave em alone", "wait no hold on don't do that I changed my mind just leave em all there", "Keep my tasks, I don't wanna delete them", "don't delete my tasks", "actually keep all of them", "I still need those"])("a no said the long way: %s", (s) => { expect(saidToCard(del, s)).toEqual({ no: true }); });
  it.each(["oh man I didn't mean it, keep my list and add milk", "delete the first two and leave the rest", "don't, and add milk", "keep it at 5", "leave the first one, delete the rest", "leave my keys at the gym", "don't forget the milk"])("holds something else: %s", (s) => { expect(saidToCard(del, s)).toBeNull(); });
  // Said twice in one breath, and with no comma: it was read as a line of its own, and "scratch that keep them" kept a note called Delete All Tasks.
  it.each(["forget it don't do that", "scratch that keep them", "no wait leave them", "never mind keep them", "nah don't do that"])("two noes are one no: %s", (s) => { expect(saidToCard(del, s) ?? answerAndMore(del, s)).toEqual(expect.anything()); const r = saidToCard(del, s) ?? answerAndMore(del, s)!; expect("how" in r ? r : { how: r, rest: "" }).toEqual({ how: { no: true }, rest: "" }); });
  it("keep it is the button that says so, where there is one", () => { const which: Ask = { ...base, kind: "choice", title: "Two of These", options: [{ key: "keep", label: "Keep It" }, { key: "drop", label: "Delete It" }] }; expect(saidToCard(which, "keep it")).toEqual({ pick: "keep" }); expect(saidToCard({ ...base, kind: "approval", title: "Save This?", act: act({ kind: "save", plan: [] }) }, "keep it")).toEqual({ yes: true }); });
  it.each([
    ["yes and add buy eggs", { yes: true }, "add buy eggs"], ["yes, and also text Kim I'm late", { yes: true }, "text Kim I'm late"], ["yes, then remind me to call her at 5", { yes: true }, "remind me to call her at 5"],
    ["no, delete the plumber one", { no: true }, "delete the plumber one"], ["no make it 8", { no: true }, "make it 8"], ["no it's already done", { no: true }, "it's already done"], ["not now, but remind me tomorrow", { no: true }, "remind me tomorrow"],
  ])("%s", (s, how, rest) => { expect(answerAndMore(del, s)).toEqual({ how, rest }); });
  it("\"yes, but make it 7\" is no yes to what the card says", () => {
    expect(answerAndMore(cancel, "yes, but make it 7")).toEqual({ how: null, rest: "make it 7" });
    expect(answerAndMore(text, "yes but say I'm 20 minutes late")).toEqual({ how: null, rest: "say I'm 20 minutes late" });
  });
  it("why he says yes, and talk behind an answer, are part of it", () => {
    expect(answerAndMore(del, "yes it's done")).toEqual({ how: { yes: true }, rest: "" });
    expect(answerAndMore(del, "yes I don't need it anymore")).toEqual({ how: { yes: true }, rest: "" });
    expect(answerAndMore(del, "no, it's fine")).toEqual({ how: { no: true }, rest: "" });
  });
  it.each(["add buy eggs and yes", "practice is at 5", "yes"])("starts with no answer: %s", (s) => { expect(answerAndMore(del, s)).toBeNull(); });
});
