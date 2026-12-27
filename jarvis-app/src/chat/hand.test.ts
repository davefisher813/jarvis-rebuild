import { describe, expect, it } from "vitest";
import { handAfter, handBody, handOpen, handWords, readReply, repliesFor, repliesTo, replyOptions, wantsAnswer, type Hand } from "./hand";

const at = Date.parse("2026-12-26T22:00:00Z");
const hand = (h: Partial<Hand> = {}): Hand => ({ job: "Book me a flight to Boston", why: "past", key: "hand-1", state: "sent", at, ...h });

describe("a job for his agents says where it is", () => {
  it("says who has it, that nobody is awake, and that it is waiting, each in its own words", () => {
    expect(handWords(hand())).toBe("Handed to your team · Book me a flight to Boston\nWaiting for one of them to pick it up · The answer lands here");
    expect(handWords(hand({ asleep: true }))).toContain("Nobody is awake right now · It is in line");
    expect(handWords(hand({ state: "waiting" }))).toBe("Going to your team · Book me a flight to Boston\nOn its way");
    expect(handWords(hand({ state: "waiting", tried: true }))).toMatch(/^Going to your team · .*\nI can’t reach them right now · It goes by itself/);
    expect(handWords(hand({ state: "waiting", alone: true }))).toContain("No agent is connected yet · Kept here");
    expect(handWords(hand({ state: "working", who: "Alfred" }))).toContain("Alfred has it");
  });
  it("is done only when one of them says so", () => {
    expect(readReply("Here is what I found: three flights.").kind).toBe("answered");
    const r = readReply("Done: JetBlue 612, Friday 7:05 AM. Nothing is paid.");
    expect(r).toEqual({ kind: "done", text: "JetBlue 612, Friday 7:05 AM. Nothing is paid." });
    const h = handAfter(hand(), r, "Alfred", at);
    expect(h.state).toBe("done");
    expect(handOpen(h)).toBe(false);
    // Finished is finished: a late word from somebody else does not open it again.
    expect(handAfter(h, readReply("Working: looking"), "Dot", at + 1)).toBe(h);
  });
  it("turns a question into taps, and one with no choices into words", () => {
    const q = readReply("Question: Which morning works?\n- Friday\n- Saturday");
    expect(q).toEqual({ kind: "asks", text: "Which morning works?", options: ["Friday", "Saturday"] });
    expect(replyOptions(q.options!).map((o) => o.label)).toEqual(["Friday", "Saturday"]);
    expect(readReply("Question: What size are the cleats?")).toEqual({ kind: "asks", text: "What size are the cleats?" });
    expect(readReply("Can’t: the airline needs his passport number.").kind).toBe("cannot");
  });
  it("sends his words, why it came, how to answer and the whole conversation", () => {
    const b = handBody(hand({ cause: "The AI account is out of credit", why: "down" }), "Fri 5:45 PM, him: Book me a flight to Boston");
    expect(b).toContain("Book me a flight to Boston");
    expect(b).toContain("out of credit");
    expect(b).toContain("Nothing here is his approval to spend, send, delete or change his calendar.");
    expect(b.indexOf("him: Book me")).toBeGreaterThan(b.indexOf("Begin with Done:"));
    expect(handBody(hand({ why: "asked", job: "Alfred, what do you think?" }), "x")).toBe("Alfred, what do you think?");
    // What he sent with it stands right under his words, where they look first.
    const p = handBody(hand(), "Fri 5:45 PM, him: Book me a flight to Boston", ["Picture: Van.png\nhttps://files.test/van.png"]);
    expect(p).toContain("Book me a flight to Boston\n\nPicture: Van.png\nhttps://files.test/van.png\n\n");
  });
  it("takes a reply by its mark, and never somebody's unrelated words in the Room", () => {
    const room = { id: "r1", at: new Date(at).toISOString() };
    const m = (o: Record<string, unknown>) => ({ id: "x", from: "Alfred", from_kind: "agent", from_connection: "c", to: "everyone", to_connection: null, to_name: null, work_item_id: null, body: "Build is green", at: new Date(at + 60_000).toISOString(), ...o }) as never;
    expect(repliesTo(m({}), room)).toBe(false);
    expect(repliesTo(m({ reply_to: "r1" }), room)).toBe(true);
    expect(repliesTo(m({ body: "Done: booked" }), room)).toBe(true);
    expect(repliesTo(m({ body: "Done: booked", reply_to: "r2" }), room)).toBe(false);
    expect(repliesTo(m({ body: "Done: booked", at: new Date(at + 3 * 3_600_000).toISOString() }), room)).toBe(false);
  });
  it("takes what they write back to his answer, and one of them going on from its own word, but not two of them talking under it", () => {
    const asked = { id: "r1", at: new Date(at).toISOString(), also: ["r3"] };
    const m = (id: string, min: number, o: Record<string, unknown>) => ({ id, from: "Alfred", from_kind: "agent", from_connection: "c", to: "everyone", to_connection: null, to_name: null, work_item_id: null, body: "Two nights, then", at: new Date(at + min * 60_000).toISOString(), ...o }) as never;
    const room = [m("d", 5, { reply_to: "b", from: "Dot", from_connection: "d" }), m("a", 1, { reply_to: "r1" }), m("b", 2, { reply_to: "r3" }), m("c", 3, { reply_to: "b" }), m("e", 6, { reply_to: "zz" }), m("f", 7, { reply_to: "b", to: "agent" })];
    expect(repliesFor(room, asked).map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
  it("knows a request and a question from news", () => {
    for (const t of ["find me a cheaper phone plan", "whats the score of the game right now", "Get me ready for tomorrow", "can you call the dentist", "why is the sky blue?", "I need you to compare two vans"]) expect(wantsAnswer(t), t).toBe(true);
    for (const t of ["practice went late", "I'm exhausted", "milk", "Marco is great with the kids"]) expect(wantsAnswer(t), t).toBe(false);
  });
});
