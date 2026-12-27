import { describe, expect, it } from "vitest";
import { meant } from "./meant";
import type { ChatMessage } from "./ChatService";
import type { Person } from "../people/types";

const NOW = Date.parse("2026-12-26T17:45:00Z");
const people = [["p1", "Marco Diaz"], ["p2", "Kim Lee"], ["p3", "Josh Rudd"], ["p4", "Josh Miller"]].map(([id, name]) => ({ id, data: { name } })) as unknown as Person[];
const his = (text: string, ago = 1) => ({ id: "u" + text, data: { role: "user", text, ts: new Date(NOW - ago * 60_000).toISOString() } }) as unknown as ChatMessage;
const app = (text: string, refs: [string, string, string][] = [], ago = 1) => ({ id: "j" + text, data: { role: "jarvis", text, ts: new Date(NOW - ago * 60_000).toISOString(), provenance: { kind: "records", refs: refs.map(([kind, id, label]) => ({ kind, id, label })) } } }) as unknown as ChatMessage;
const read = (text: string, before: ChatMessage[]) => meant(text, { prior: null, history: [...before, his(text, 0)], people, now: NOW });

describe("what a line points back at", () => {
  const marco = [his("when did i last talk to marco"), app("Marco Diaz · 2 Days Ago", [["person", "p1", "Marco Diaz"]])];
  it.each([
    ["what's his number", "what's Marco Diaz's number"], ["text him i'm running late", "text Marco Diaz i'm running late"], ["what did he say about the roster", "what did Marco Diaz say about the roster"],
    ["when is his birthday", "when is Marco Diaz's birthday"], ["remind me to call him tomorrow at 9", "remind me to call Marco Diaz tomorrow at 9"], ["let them know practice is off", "let Marco Diaz know practice is off"],
  ])("a person: %s", (said, want) => { expect(read(said, marco)).toBe(want); });
  it("a name in the line itself is who it is about", () => { expect(read("call Kim and ask her about the field", marco)).toBe("call Kim and ask her about the field"); });
  it("nobody is guessed: two people, or half an hour ago", () => {
    // Two contacts are called Josh. The name he said is the name it goes by, and which of the two it is gets asked before anything is written.
    expect(read("text him i'm late", [his("josh has the balls")])).toBe("text Josh i'm late");
    expect(read("text him i'm late", [his("josh and marco have the balls")])).toBe("text him i'm late");
    expect(read("text him i'm late", [his("marco has the balls", 45)])).toBe("text him i'm late");
  });
  const dinner = [his("whats next"), app("Dinner with Marco · 7:00 PM", [["event", "e1", "Dinner with Marco"]])];
  it.each([["where is it", "where is Dinner with Marco"], ["what time does that end", "what time does Dinner with Marco end"], ["what time is it", "what time is it"], ["is it friday", "is it friday"]])("the one thing shown: %s", (said, want) => { expect(read(said, dinner)).toBe(want); });
  it("is left alone where two things were shown, and where it is not asked about", () => {
    expect(read("where is it", [app("2 Events", [["event", "a", "A"], ["event", "b", "B"]])])).toBe("where is it");
    expect(read("text Kim that i'm late", dinner)).toBe("text Kim that i'm late");
    expect(read("buy it", dinner)).toBe("buy it");
  });
  it("carries a question on to another day", () => { expect(meant("and tomorrow?", { prior: { question: "what's on today" }, history: [his("and tomorrow?", 0)], people, now: NOW })).toBe("what's on tomorrow"); });
});
