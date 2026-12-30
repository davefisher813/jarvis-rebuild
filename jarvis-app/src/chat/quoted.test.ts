import { describe, expect, it } from "vitest";
import type { ChatMessage } from "./ChatService";
import type { ChatMessageData } from "./types";
import { keepAct, type Ask } from "./ask";
import { quotedBy, readFrom } from "./quoted";
import { threadFor, transcript } from "./thread";
import { onMessage } from "./team";
import { lastDone } from "./lastDone";

const NOW = Date.parse("2026-12-26T17:45:00Z"), ago = (mins: number) => new Date(NOW - mins * 60_000).toISOString();
const line = (id: string, role: "user" | "jarvis", text: string, mins: number, more: Partial<ChatMessageData> = {}): ChatMessage => ({ id, data: { role, text, ts: ago(mins), ...more } });
const done = (title: string, id: string, mins: number, plan?: Ask["plan"]): Partial<ChatMessageData> => ({ provenance: { kind: "records", refs: [{ kind: "task", id, label: title }],
  ask: { kind: "approval", state: "done", at: NOW - mins * 60_000, title: "Save Task?", act: keepAct({ kind: "create_task", text: title, due: null, priority: null } as never), undo: "{}", ...(plan ? { plan } : {}) } } });

const said = [
  line("u1", "user", "add milk", 300), line("a1", "jarvis", "Added: Milk", 300, done("Milk", "t1", 300)),
  line("u2", "user", "what's late", 200), line("a2", "jarvis", "2 Things Late", 200, { provenance: { kind: "records", refs: [{ kind: "task", id: "t8", label: "Report" }] } }),
  line("u3", "user", "add eggs and add bread", 100), line("p3", "jarvis", "add eggs and add bread", 100, { provenance: { kind: "records", plan: { title: "Add eggs and add bread", n: 2 } } }),
  line("j1", "jarvis", "Added: Eggs", 100, done("Eggs", "t2", 100, { id: "p3", n: 0 })), line("j2", "jarvis", "Added: Bread", 100, done("Bread", "t3", 100, { id: "p3", n: 1 })),
];
const answering = (id: string, text = "make it Friday") => { const q = said.find((m) => m.id === id)!; return [...said, line("now", "user", text, 0, { reply: { id, role: q.data.role, text: q.data.text } })]; };

describe("his line, read from the message it answers", () => {
  it("nothing answered, or the message gone, is read as it stands", () => {
    expect(readFrom([...said, line("now", "user", "make it Friday", 0)], "now", NOW)).toBeNull();
    expect(readFrom([...said, line("now", "user", "make it Friday", 0, { reply: { id: "gone", role: "user", text: "x" } })], "now", NOW)).toBeNull();
    expect(quotedBy(answering("a1"), "now")?.id).toBe("a1");
  });
  it("one receipt is that one alone, right before his line, and it is the last thing done", () => {
    const r = readFrom(answering("a1"), "now", NOW)!;
    expect(r.history.map((m) => m.id)).toEqual(["u2", "a2", "u3", "p3", "j1", "j2", "u1", "a1", "now"]);
    expect(r.turn.map((m) => m.id)).toEqual(["u1", "a1"]);
    expect(lastDone(r.history, NOW).made.map((x) => x.title)).toEqual(["Milk"]);
    expect(lastDone(answering("a1"), NOW).made).toEqual([]);
  });
  it("the records it was read from are not touched", () => {
    const all = answering("a1"), was = JSON.stringify(all);
    readFrom(all, "now", NOW);
    expect(JSON.stringify(all)).toBe(was);
    expect(readFrom(all, "now", NOW)!.turn[1]!.data.ts).toBe(ago(300));
  });
  it("one job of a plan is that job; the plan, or his own line, is all of them", () => {
    expect(lastDone(readFrom(answering("j1"), "now", NOW)!.history, NOW).made.map((x) => x.title)).toEqual(["Eggs"]);
    for (const id of ["p3", "u3"]) expect(lastDone(readFrom(answering(id), "now", NOW)!.history, NOW).made.map((x) => x.title)).toEqual(["Eggs", "Bread"]);
  });
  it("an answer brings the question it answered with it", () => {
    expect(readFrom(answering("a2", "and Monday?"), "now", NOW)!.prior).toEqual({ question: "what's late", refs: [{ kind: "task", id: "t8", label: "Report" }] });
    expect(readFrom(answering("a1"), "now", NOW)!.prior).toBeNull();
  });
  it("a card still waiting keeps its own hour: its five minutes are not given back", () => {
    const all = answering("a1"), open = all.map((m) => (m.id === "a1" ? { ...m, data: { ...m.data, provenance: { ...m.data.provenance!, ask: { ...m.data.provenance!.ask!, state: "open" as const } } } } : m));
    expect(readFrom(open, "now", NOW)!.history.find((m) => m.id === "a1")!.data.provenance!.ask!.at).toBe(NOW - 300 * 60_000);
  });
});

describe("what the others are told it answers", () => {
  it("the AI hears the quote on the line itself, and on every line that carries one", () => {
    const turns = threadFor([...answering("a2", "and Monday?"), line("b", "jarvis", "Nothing Monday", 0, { provenance: { kind: "records" } }), line("last", "user", "ok", 0)], { id: "last", text: "ok" });
    expect(turns.map((t) => t.content).join("\n")).toContain("[Replying to your earlier message: \"2 Things Late\"]\nand Monday?");
  });
  it("somebody who was not in the conversation is told whose words they were", () => {
    expect(transcript(answering("u1", "do this"), 9_000)).toContain("him: (answering his own earlier message, \"add milk\") do this");
    expect(transcript(answering("a2", "why?"), 9_000)).toContain("him: (answering an earlier message, \"2 Things Late\") why?");
  });
  it("one of his agents is told what he answers, and a long one is cut", () => {
    expect(onMessage("yes go ahead", "Alfred", "Renew the permit?")).toBe("yes go ahead\n\nHe is answering this, which Alfred said earlier in his chat:\n\"Renew the permit?\"");
    expect(onMessage("yes", "he", "x".repeat(5_000)).length).toBeLessThan(1_800);
  });
});
