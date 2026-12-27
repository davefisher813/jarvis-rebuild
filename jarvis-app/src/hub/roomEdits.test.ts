// THE ROOM AS HE READS IT (hub/roomEdits.ts): his correction stands in the line it corrects, a line he took back is not drawn, and
// neither is ever a line of its own. What he has just done counts from the list on the phone; one that failed puts the line back.
import { describe, expect, it } from "vitest";
import type { Outgoing } from "../box/outbox";
import type { RoomMessage } from "./hubClient";
import { backBody, editBody, roomView } from "./roomEdits";

const at = (n: number) => new Date(Date.UTC(2020, 0, 1, 12, n)).toISOString();
const msg = (id: string, n: number, o: Partial<RoomMessage> = {}): RoomMessage => ({ id, from: "Dave", from_kind: "user", from_connection: null, to: "everyone", to_connection: null,
  to_name: null, work_item_id: null, body: "Good. Land it.", at: at(n), purpose: "information", reply_to: null, ...o });
const dot = (id: string, n: number, o: Partial<RoomMessage> = {}) => msg(id, n, { from: "Dot", from_kind: "agent", from_connection: "c-dot", body: "The proof passed.", ...o });
const going = (o: Partial<Outgoing>): Outgoing => ({ id: "o1", text: "", files: [], to: null, toName: null, at: 0, state: "waiting", tries: 0, ...o });
const read = (room: RoomMessage[], sent: Outgoing[] = []) => roomView(room, sent).map((m) => [m.id, m.body, !!m.edited, m.trouble?.purpose ?? null]);

describe("what the Room holds", () => {
  it("a correction is read into the line it corrects and is not a line", () => {
    expect(read([dot("m1", 0), msg("m2", 1), msg("m3", 2, { purpose: "correction", reply_to: "m2", body: "Good. Land it today." })]))
      .toEqual([["m1", "The proof passed.", false, null], ["m2", "Good. Land it today.", true, null]]);
  });
  it("the newest correction wins, whatever order the Room hands them in", () => {
    expect(read([msg("m4", 3, { purpose: "correction", reply_to: "m2", body: "Third words." }), msg("m2", 1), msg("m3", 2, { purpose: "correction", reply_to: "m2", body: "Second words." })]))
      .toEqual([["m2", "Third words.", true, null]]);
  });
  it("a line he took back is not drawn, and neither is the cancellation", () => {
    expect(read([dot("m1", 0), msg("m2", 1), msg("m3", 2, { purpose: "cancellation", reply_to: "m2", body: "I took this message back." })])).toEqual([["m1", "The proof passed.", false, null]]);
  });
  it("taken back stays taken back, even with a correction beside it", () => {
    expect(read([msg("m2", 1), msg("m3", 2, { purpose: "cancellation", reply_to: "m2" }), msg("m4", 3, { purpose: "correction", reply_to: "m2", body: "Late words." })])).toEqual([]);
  });
  it("a correction whose first message is further back than the Room hands over is still not a line", () => {
    expect(read([msg("m3", 2, { purpose: "correction", reply_to: "gone", body: "New words." }), dot("m4", 3)])).toEqual([["m4", "The proof passed.", false, null]]);
  });
  it("an assistant's own correction, and one of his about an assistant's message, stay the plain lines they are", () => {
    const room = [dot("m1", 0), dot("m5", 1, { purpose: "correction", reply_to: "m1", body: "The proof passed on four." }), msg("m6", 2, { purpose: "correction", reply_to: "m1", body: "Four, not five." })];
    expect(read(room).map((r) => r[0])).toEqual(["m1", "m5", "m6"]);
    expect(read(room)[0]).toEqual(["m1", "The proof passed.", false, null]);
  });
  it("a plain reply of his is a line as before", () => {
    expect(read([dot("m1", 0), msg("m2", 1, { reply_to: "m1" })]).map((r) => r[0])).toEqual(["m1", "m2"]);
  });
  it("a long message that went in pieces is one line, and its correction stands for the whole", () => {
    const room = [msg("p1", 1, { body: "[Part 1 of 2]\nFirst half" }), msg("p2", 2, { body: "[Part 2 of 2]\nSecond half" }), msg("c", 3, { purpose: "correction", reply_to: "p1", body: "Short now." })];
    expect(read(room)).toEqual([["p1", "Short now.", true, null]]);
  });
});

describe("what he has just done, before the Room holds it", () => {
  it("an edit still on the phone shows at once", () => {
    expect(read([msg("m2", 1)], [going({ about: { id: "m2", purpose: "correction" }, text: "Land it today." })])).toEqual([["m2", "Land it today.", true, null]]);
  });
  it("a taking back still on the phone hides the line at once", () => {
    expect(read([msg("m2", 1)], [going({ about: { id: "m2", purpose: "cancellation" }, text: "x", state: "sending" })])).toEqual([]);
  });
  it("one that could not be posted puts the line back as the Room holds it, and says which it was", () => {
    expect(read([msg("m2", 1)], [going({ about: { id: "m2", purpose: "cancellation" }, text: "x", state: "failed", why: "MODULE_UNAVAILABLE" })])).toEqual([["m2", "Good. Land it.", false, "cancellation"]]);
    expect(roomView([msg("m2", 1)], [going({ about: { id: "m2", purpose: "correction" }, text: "x", state: "failed", why: "NOT_FOUND" })])[0]!.trouble).toEqual({ id: "o1", purpose: "correction", why: "NOT_FOUND" });
  });
  it("a plain send in the list changes nothing here", () => {
    expect(read([msg("m2", 1)], [going({ text: "Another message" })])).toEqual([["m2", "Good. Land it.", false, null]]);
  });
});

describe("what his assistants are sent", () => {
  it("an edit is the new words, with the files the message carried under them as it carried them", () => {
    const file = "Picture: plan.png\nhttps://x.supabase.co/storage/v1/object/sign/user-files/u/room/plan.png?token=t";
    expect(editBody("  New words ", "Old words\n\n" + file)).toBe("New words\n\n" + file);
    expect(editBody("New words", "Old words")).toBe("New words");
  });
  it("a taking back says so in a sentence and quotes the first line of what was taken back", () => {
    expect(backBody("Ship it tonight.\nAll of it.")).toBe("I took this message back. Please disregard it.\n> Ship it tonight.");
  });
});
