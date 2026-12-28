// WHAT IS READ ON THE SERVER ABOUT HIS ASSISTANTS, AND WHAT READING IT MARKS (chat/flagged.ts). What is still open is asked about behind his back, every time a card
// may come up, so it is read off the tables and marks nothing: the one read with all of it (continuity_overview) marks his questions delivered, and "delivered"
// means it was in front of him.
import { describe, expect, it } from "vitest";
import { askedOf, flaggedBy } from "./flagged";
import { standIn } from "../intake/standin.test.kit";
import type { RpcClient } from "../hub/hubClient";
import type { ContinuityOverview } from "../hub/hubClient";

const Q = "81000000-0000-4000-8000-000000000001", R = "82000000-0000-4000-8000-000000000001";
const server = () => {
  const db = standIn({ seats: [{ id: "64000000-0000-4000-8000-000000000001", name: "Dot", token: `jarvis_agent_${"d".repeat(43)}` }] });
  db.waiting.push({ id: Q, kind: "question", title: "Which van?", at: Date.now() }, { id: R, kind: "request", title: "Order the balls", at: Date.now() });
  return { db, client: db.client as unknown as RpcClient };
};

describe("what of theirs is still open", () => {
  it("is read off the tables, and the read that marks his questions delivered is not made", async () => {
    const { db, client } = server(), open = await flaggedBy(client).work();
    expect([[...open.question!], [...open.request!], [...open.flag!]]).toEqual([[Q], [R], []]);
    expect(db.calls.map((c) => c.path).sort()).toEqual(["room_state", "select work_question", "select work_request"]);
  });
  it("a list that could not be read is not known, and the others still are", async () => {
    const { db, client } = server();
    db.down.add("work_question"); db.down.add("room_state");
    const open = await flaggedBy(client).work();
    expect([open.question, open.flag, [...open.request!]]).toEqual([null, null, [R]]);
  });
  it("nor when he asks what they flagged and none of it is a question", async () => {
    const { db, client } = server();
    await askedOf(client).flags();
    expect(db.calls.map((c) => c.path)).toEqual(["intake_digest"]);
  });
});

describe("a job of theirs, in words", () => {
  const job = (j: object) => ({ id: "j", title: "fix the booking page", goal: "a page that books", status: "in_progress", next_owner: "Dot", waiting_on: null, due_at: null, safe_next: null, held: false, blocked_by: [], uncertain: null, updated_at: "", ...j });
  const said = async (items: object[], more: Partial<ContinuityOverview> = {}) => {
    const client = { rpc: async (fn: string) => ({ data: fn === "continuity_overview" ? { items, holds: [], rulings: [], ...more } : { seats: [], flags: [] }, error: null }) } as unknown as RpcClient;
    const a = (await askedOf(client).asked())!;
    return { yours: a.yours, inHand: a.inHand };
  };
  it("its step in hand, what holds it, and what its assistant is not sure of", async () => {
    expect(await said([job({}), job({ status: "ready" }), job({ status: "waiting" }), job({ held: true }), job({ blocked_by: [{ id: "x", title: "y", status: "ready" }] }), job({ uncertain: "the price is a guess" })])).toEqual({ yours: [], inHand: [
      ...["Under Way", "Not Started", "Waiting", "On Hold", "Blocked"].map((state) => ({ title: "Fix the Booking Page", who: "Dot", state })), { title: "Fix the Booking Page", who: "Dot", state: "Under Way", why: "The Price Is a Guess" }] });
  });
  it("one whose next step is his says what it waits for, and one waiting for his approval says it wants his OK", async () => {
    const got = await said([job({ next_owner: "Dave", waiting_on: "pick a layout" }), job({ id: "b" })], { tracks: { b: { track: "software", scope: null, starts: "ask" } } });
    expect(got).toEqual({ inHand: [], yours: [{ title: "Fix the Booking Page", who: "Dave", state: "Waits on You", why: "Pick a Layout" }, { title: "Fix the Booking Page", who: "Dot", state: "Wants Your OK", why: "A Page That Books", ok: true }] });
  });
  it("a step that failed leads, in the words it was reported with", async () => {
    const track = { track: "software", reached: "implemented", reached_at: null, last: "verified", complete: false, failed: { stage: "tested", outcome: "failed", evidence: "Two of nine checks red", evidence_ref: null, by: "Dot", at: "" }, stages: [], starts: "ask" };
    expect((await said([job({})], { stages: { j: [track] } } as never)).inHand).toEqual([{ title: "Fix the Booking Page", who: "Dot", state: "Tests Failed", why: "Two of Nine Checks Red" }]);
  });
  it("one that waits on a question of his is that question, and is not said twice", async () => {
    expect(await said([job({ next_owner: "Dave", status: "waiting" })], { questions: [{ id: Q, work_item_id: "j", blocked_work: [], asked_by: "Dot", question: "Which?" }] } as never)).toEqual({ yours: [], inHand: [] });
  });
});
