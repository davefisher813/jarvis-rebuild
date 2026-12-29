import { describe, it, expect } from "vitest";
import type { ChatMessage } from "../chat/ChatService";
import type { Ask } from "../chat/ask";
import { OWN_EVENTS_ACTION, OWN_EVENTS_FIRST, OWN_EVENTS_ID, ownEventsApproved, ownEventsSeen } from "./ownEvents";
import { pickOne, dismissed, confirmed, type SuggestMemory } from "./behaviour";

// E8b (28 December 2026): the offer is counted from his own conversation, said only while his tier is Ask Me, and goes through the gate.
const event = (title: string, unsure = false) => JSON.stringify({ kind: "save", plan: [{ kind: "event", title, ...(unsure ? { unsure: true } : {}) }] });
const line = (ask: Partial<Ask>, i = 0): ChatMessage => ({ id: "m" + i + Math.random(), data: { role: "assistant", text: "", provenance: { kind: "ai", ask: { kind: "approval", state: "done", at: 1, title: "Add This Event?", own: true, act: event("Dinner"), ...ask } } } } as unknown as ChatMessage);
const NONE: SuggestMemory = { stopped: [], dismissed: {}, confirmed: [] };
const TODAY = new Date().toLocaleDateString("en-CA");

describe("his own typed events, approved as written", () => {
  it("counts only cards from his own sure words that he approved and did not take back", () => {
    const lines = [
      line({}), line({}), line({}),
      line({ state: "declined" }), line({ state: "undone" }), line({ state: "open" }),
      line({ pasted: true }), line({ own: undefined }), line({ by: "Duet" }),
      line({ act: event("Lunch", true) }),
      line({ act: JSON.stringify({ kind: "save", plan: [{ kind: "task", title: "Call" }] }) }),
      line({ act: JSON.stringify({ kind: "move_event", id: "e1" }) }),
      line({ kind: "question" }),
    ];
    expect(ownEventsApproved(lines)).toBe(3);
  });

  it("says nothing under the first count, and nothing unless the tier is Ask Me", () => {
    const two = [line({}), line({})], three = [...two, line({})];
    expect(OWN_EVENTS_FIRST).toBe(3);
    expect(ownEventsSeen(two, "ask")).toBeNull();
    expect(ownEventsSeen(three, "free")).toBeNull();
    expect(ownEventsSeen(three, "never")).toBeNull();
    expect(ownEventsSeen(three, "ask")).toMatchObject({ id: OWN_EVENTS_ID, kind: "ownEvents", count: 3, action: OWN_EVENTS_ACTION, impact: "3 Extra Taps", source: "From Event Cards You Approved in Chat" });
  });

  it("goes through the gate: waved off it rests and then needs more, and once answered it is never said again", () => {
    const seen = ownEventsSeen([line({}), line({}), line({})], "ask")!;
    expect(pickOne([seen], NONE, TODAY)).toBe(seen);
    const waved = dismissed(NONE, seen, TODAY);
    expect(pickOne([seen], waved, TODAY)).toBeNull();
    expect(pickOne([seen], confirmed(NONE, seen, TODAY), TODAY)).toBeNull();
    expect(pickOne([seen], { ...NONE, stopped: ["ownEvents"] }, TODAY)).toBeNull();
  });
});
