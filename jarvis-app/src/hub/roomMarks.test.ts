// @vitest-environment jsdom
// HIS MARKS ON A ROOM MESSAGE (hub/roomMarks.ts): on this phone, under his own account's key, and gone when the last one is taken off.
import { afterEach, describe, expect, it } from "vitest";
import { forgetRoomMarks, markRoom, roomMarks } from "./roomMarks";
import { roomStarred } from "../chat/ConversationTools";

afterEach(() => { localStorage.clear(); forgetRoomMarks(); });
const about = { who: "Dot", text: "The wake proof passed.", at: new Date().toISOString() };

describe("a Room message's marks", () => {
  it("are kept under the account's own key, and another account reads none of them", () => {
    markRoom("dave", "m1", about, { star: "2020-01-01T00:00:00.000Z" });
    expect(Object.keys(localStorage)).toEqual(["jarvis.room.marks.v1:dave"]);
    expect(roomMarks("dave").m1).toMatchObject({ star: "2020-01-01T00:00:00.000Z", who: "Dot", text: "The wake proof passed." });
    expect(roomMarks("someone-else")).toEqual({});
    forgetRoomMarks();
    expect(roomMarks("dave").m1?.star, "read back from the phone").toBe("2020-01-01T00:00:00.000Z");
  });
  it("a star, a pin and a reaction stand side by side, and each comes off by itself", () => {
    markRoom("dave", "m1", about, { star: "s" });
    markRoom("dave", "m1", about, { pin: "p" });
    markRoom("dave", "m1", about, { react: ["👍", "👀"] });
    expect(roomMarks("dave").m1).toMatchObject({ star: "s", pin: "p", react: ["👍", "👀"] });
    markRoom("dave", "m1", about, { pin: undefined });
    expect(roomMarks("dave").m1).toMatchObject({ star: "s", react: ["👍", "👀"] });
    expect(roomMarks("dave").m1!.pin).toBeUndefined();
  });
  it("a message with no mark left is forgotten, and so is the key", () => {
    markRoom("dave", "m1", about, { react: ["👍"] });
    markRoom("dave", "m1", about, { react: [] });
    expect(roomMarks("dave")).toEqual({});
    expect(localStorage.length).toBe(0);
  });
  it("signed out, nothing is kept", () => {
    markRoom(null, "m1", about, { star: "s" });
    expect(localStorage.length).toBe(0);
  });
  it("a starred Room message reads as a line of Starred Messages, by who said it", () => {
    markRoom("dave", "m1", about, { star: "s1" });
    markRoom("dave", "m2", { who: "You", text: "Good. Land it.", at: about.at }, { star: "s2" });
    markRoom("dave", "m3", about, { pin: "p" });
    const rows = roomStarred(roomMarks("dave"));
    expect(rows.map((m) => [m.id, m.data.role, m.data.text, m.data.provenance?.kind === "team" ? m.data.provenance.who : null])).toEqual([["m1", "jarvis", "The wake proof passed.", "Dot"], ["m2", "user", "Good. Land it.", null]]);
  });
});
