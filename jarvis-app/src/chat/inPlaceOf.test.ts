// @vitest-environment jsdom
// A CHANGED LINE STANDS FOR THE FIRST ONE (inPlaceOf.ts), without a screen: what belongs to a line of his, what of it is taken back, what stays, and what an earlier try at an answer
// only said. The same on the real screen: ChatFlow.resend.test.tsx. What is saved, over every kind of thing: stress/resend.test.kit.ts.
import { beforeEach, describe, expect, it } from "vitest";
import type { Ask } from "./ask";
import { askOf, saidBy } from "./ask";
import type { ChatMessage } from "./ChatService";
import type { ChatMessageData } from "./types";
import { answeredWith, cameToNothing, insteadOf, onlySaid, setInstead, takeThePlaceOf, turnOf } from "./inPlaceOf";
import { mostlyPasted } from "./pastedWords";

const NOW = 1_900_000_000_000, ts = new Date(NOW).toISOString();
const you = (id: string, text: string, more: Partial<ChatMessageData> = {}): ChatMessage => ({ id, data: { role: "user", text, ts, ...more } });
const app = (id: string, text: string, provenance: ChatMessageData["provenance"] = { kind: "ai" }, more: Partial<ChatMessageData> = {}): ChatMessage => ({ id, data: { role: "jarvis", text, ts, provenance, ...more } });
const ask = (id: string, a: Partial<Ask>): ChatMessage => app(id, a.title ?? "Saved: Buy Tape", { kind: "records", ask: { kind: "approval", state: "done", at: NOW - 1000, title: "Buy Tape", act: "{}", undo: "{}", ...a } });
let list: ChatMessage[], did: string[];
const deps = {
  list: async () => list, now: () => NOW,
  undo: async (id: string) => { did.push(`undo ${id}`); list = list.map((m) => (m.id === id ? app(m.id, "Undone", { kind: "records", ask: { ...askOf(m)!, state: "undone", undo: undefined } }) : m)); },
  leave: async (m: ChatMessage) => { did.push(`leave ${m.id}`); list = list.filter((x) => x.id !== m.id); },
};
const ids = () => list.map((m) => m.id).join(" ");
beforeEach(() => { did = []; localStorage.clear(); });

describe("the line his next one stands for", () => {
  it("is kept for its own conversation, until it is taken off", () => {
    setInstead("chat:a", { id: "u1", text: "buy tape" });
    expect(insteadOf("chat:a")).toEqual({ id: "u1", text: "buy tape" });
    expect(insteadOf("chat:b")).toBeNull();
    setInstead("chat:a", null);
    expect(insteadOf("chat:a")).toBeNull();
  });
  it("and a copy that cannot be read is no line at all", () => {
    localStorage.setItem("haigen.instead.v1:chat:a", "{not json");
    expect(insteadOf("chat:a")).toBeNull();
    localStorage.setItem("haigen.instead.v1:chat:a", JSON.stringify({ id: 4 }));
    expect(insteadOf("chat:a")).toBeNull();
  });
});

describe("what came of a line", () => {
  it("is everything up to the next thing he said", () => {
    const all = [you("u1", "a"), app("j1", "b"), app("j2", "c"), you("u2", "d"), app("j3", "e")];
    expect(turnOf(all, "u1").map((m) => m.id)).toEqual(["u1", "j1", "j2"]);
    expect(turnOf(all, "u2").map((m) => m.id)).toEqual(["u2", "j3"]);
    expect(turnOf(all, "gone")).toEqual([]);
  });
  it("is nothing when it was only answered, asked about or held", () => {
    for (const m of [app("j", "An answer"), ask("j", { state: "open" }), ask("j", { state: "declined" }), ask("j", { state: "undone" }), app("j", "Holding this", { kind: "records", later: { text: "x", saidAt: ts } as never })]) expect(cameToNothing([you("u", "x"), m], "u")).toBe(true);
    for (const m of [ask("j", {}), ask("j", { state: "running" }), app("j", "Sent", { kind: "records", hand: {} as never }), app("j", "An answer", { kind: "ai" }, { star: ts })]) expect(cameToNothing([you("u", "x"), m], "u")).toBe(false);
  });
});

describe("taking its place", () => {
  it("takes back what it did, newest first, and both leave", async () => {
    list = [you("u0", "before"), you("u1", "buy tape and call Kim"), ask("j1", {}), ask("j2", {}), you("u2", "the new one")];
    expect(await takeThePlaceOf("u1", deps)).toBe(true);
    expect(did).toEqual(["undo j2", "undo j1", "leave j1", "leave j2", "leave u1"]);
    expect(ids()).toBe("u0 u2");
  });
  it("done twice, it does nothing twice", async () => {
    list = [you("u1", "buy tape"), ask("j1", {}), you("u2", "the new one")];
    await takeThePlaceOf("u1", deps); did = [];
    expect(await takeThePlaceOf("u1", deps)).toBe(true);
    expect(did).toEqual([]);
  });
  it("what cannot be taken back stays, with the line that asked for it, and the rest leaves", async () => {
    // Older than an Undo lasts, with his agents, and one being made right now.
    for (const kept of [ask("j1", { at: NOW - 30 * 86_400_000 }), app("j1", "With Alfred", { kind: "records", hand: {} as never }), ask("j1", { state: "running", undo: undefined })]) {
      did = [];
      list = [you("u1", "x"), kept, app("j2", "And an answer"), you("u2", "the new one")];
      expect(await takeThePlaceOf("u1", deps)).toBe(false);
      expect(ids()).toBe("u1 j1 u2");
    }
  });
  it("an Undo that had to leave something alone is something that stays", async () => {
    list = [you("u1", "buy tape"), ask("j1", {}), you("u2", "the new one")];
    const left = { ...deps, undo: async () => { list = list.map((m) => (m.id === "j1" ? ask("j1", { undo: undefined }) : m)); } };
    expect(await takeThePlaceOf("u1", left)).toBe(false);
    expect(ids()).toBe("u1 j1 u2");
  });
  it("a suggestion that came up beside it, and a question from one of his agents, are no part of it", async () => {
    list = [you("u1", "x"), app("j1", "An answer"), ask("s1", { kind: "suggestion", state: "open" }), ask("q1", { kind: "question", state: "open", by: "Alfred" }), app("t1", "On it", { kind: "team", who: "Alfred" }), you("u2", "the new one")];
    expect(await takeThePlaceOf("u1", deps)).toBe(true);
    expect(ids()).toBe("s1 q1 t1 u2");
  });
  it("an answer he marked is his to keep", async () => {
    list = [you("u1", "x"), app("j1", "An answer", { kind: "ai" }, { star: ts }), you("u2", "the new one")];
    expect(await takeThePlaceOf("u1", deps)).toBe(false);
    expect(ids()).toBe("u1 j1 u2");
  });
  it("the card it was the answer to is known by that line, as it stood before it", () => {
    const open: Ask = { kind: "choice", state: "open", at: NOW, title: "Which Jesse?", options: [{ key: "a", label: "Jesse Reed" }] };
    const m = app("c1", "Which Jesse?\nJesse Reed", { kind: "records", ask: { ...saidBy(open, "u1"), state: "done" } });
    expect(answeredWith([m, you("u1", "Reed")], "u1")?.id).toBe("c1");
    expect(answeredWith([m], "u2")).toBeNull();
    expect(JSON.parse(askOf(m)!.said!.was)).toEqual(open);
    // Answered a second time, it is still the card and not a card inside a card.
    expect(JSON.parse(saidBy(saidBy(open, "u1"), "u2").said!.was)).toEqual(open);
  });
});

describe("another try at an answer", () => {
  it("takes the place of what the first try only said, and of nothing it did, asked or was given to keep", () => {
    const all = [you("u1", "x"), app("j1", "An answer"), app("j2", "Couldn't reach", { kind: "error" }), app("j3", "Stopped", { kind: "records" }), app("j4", "Starred", { kind: "ai" }, { star: ts }), ask("j5", {}), ask("j6", { state: "open" }),
      app("j7", "Holding this", { kind: "records", later: {} as never }), app("j8", "From the records", { kind: "records" }), you("u2", "y"), app("j9", "Another")];
    expect(onlySaid(all, "u1").map((m) => m.id)).toEqual(["j1", "j2", "j3"]);
  });
});

describe("pasted words he put right", () => {
  it("are pasted still when most of what he sends stood in them", () => {
    const was = "Team dinner Friday at 7pm at Luigi's on Main";
    expect(mostlyPasted("Team dinner Friday at 6pm at Luigi's on Main", was)).toBe(true);
    expect(mostlyPasted("Dinner Friday", was)).toBe(true);
    expect(mostlyPasted("remind me to call Kim about the jerseys", was)).toBe(false);
    expect(mostlyPasted("   ", was)).toBe(false);
  });
});
