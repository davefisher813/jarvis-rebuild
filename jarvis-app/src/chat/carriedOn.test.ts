// "AND MONDAY?" is the question before it with one part changed (carriedOn.ts). A fixed Saturday, handed in.
import { describe, expect, it } from "vitest";
import type { ChatMessage } from "./ChatService";
import type { Person } from "../people/types";
import { carriedOn, changedTo } from "./carriedOn";

const TODAY = "2026-12-26", NOW = new Date("2026-12-26T17:45:00").getTime();
const people = [{ id: "k", data: { name: "Kim Lee" } }, { id: "m", data: { name: "Marco Diaz" } }] as unknown as Person[];
const to = (asked: string, now: string) => changedTo(asked, now, TODAY, people);
const talk = (...said: [string, number][]): ChatMessage[] => said.map(([text, ago], i) => ({ id: `m${i}`, data: { role: "user", text, ts: new Date(NOW - ago * 60_000).toISOString() } }) as unknown as ChatMessage);

describe("one part of the question, changed", () => {
  it.each<[string, string, string]>([
    ["what's on tomorrow", "and Monday?", "what's on Monday?"],
    ["what's due tomorrow", "and Tuesday?", "what's due on Tuesday?"],
    ["what did I spend this week", "and last week?", "what did I spend last week?"],
    ["am I free Monday at 5", "and at 6?", "am I free Monday at 6?"],
    ["am I free Monday at 5", "what about Tuesday", "am I free on Tuesday at 5?"],
    ["what's Marco's number", "and Kim's?", "what's Kim's number?"],
    ["when do I see Kim", "and Marco?", "when do I see Marco?"],
    ["what's on tomorrow morning", "and in the afternoon?", "what's on tomorrow in the afternoon?"],
    ["how much did I spend on gas this month", "and food?", "how much did I spend on food this month?"],
  ])("“%s” and then “%s”", (asked, now, whole) => expect(to(asked, now)).toBe(whole));
  it("the day after stands on the day he had asked about", () => {
    expect(to("what's on tomorrow", "and the day after?")).toBe("what's on December 28?");
    expect(to("what's on tomorrow", "the next day?")).toBe("what's on December 28?");
    expect(to("what's on Friday", "and the day before?")).toBe("what's on December 31?");
  });
  it.each(["and buy eggs", "and add milk", "and call Kim", "thanks", "ok", "and it was great"])("“%s” is no part of it", (now) => expect(to("what's on tomorrow", now)).toBeNull());
});

describe("read from the conversation", () => {
  it("carries on through the follow-ups between", () => {
    expect(carriedOn("and Wednesday?", talk(["what's on tomorrow", 3], ["and Monday?", 2]), people, NOW)).toBe("what's on Wednesday?");
    expect(carriedOn("and the day after that?", talk(["what's on tomorrow", 3], ["and the day after?", 2]), people, NOW)).toBe("what's on December 29?");
  });
  it("only under a question, and only while it is still what they are on", () => {
    expect(carriedOn("and Tuesday", talk(["buy eggs", 1]), people, NOW)).toBeNull();
    expect(carriedOn("and Tuesday?", talk(["what's on tomorrow", 90]), people, NOW)).toBeNull();
    expect(carriedOn("and Tuesday?", [], people, NOW)).toBeNull();
  });
});
