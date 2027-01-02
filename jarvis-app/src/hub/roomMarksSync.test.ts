// @vitest-environment jsdom
// HIS MARKS ACROSS HIS PHONES (0113, hub/roomMarksSync.ts): a mark waits on the phone until the server has it, the newer change wins, a
// mark taken off elsewhere comes off here, and on a server without 0113 everything is on the phone as it was.
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetRoomMarks, markRoom, onRoomMark, roomMarks } from "./roomMarks";
import { forgetMarksSync, marksWaiting, mergeMarks, noteMark, syncRoomMarks } from "./roomMarksSync";
import type { RpcClient } from "../substrate/commands/errors";

afterEach(() => { localStorage.clear(); forgetRoomMarks(); forgetMarksSync(); });
const M1 = "11111111-2222-4333-8444-555555555555", M2 = "21111111-2222-4333-8444-555555555555";
const about = { who: "Dot", text: "A line in the Room.", at: new Date().toISOString() };
const row = (id: string, over: Record<string, unknown> = {}) => ({ id, star: null, pin: null, react: [], at: new Date().toISOString(), who: "Duet", text: "From the other phone.", said_at: new Date().toISOString(), ...over });
/** A server with 0113: it keeps what is put and hands it back. */
function server(rows: ReturnType<typeof row>[] = []) {
  const put: unknown[] = [];
  const rpc = vi.fn(async (fn: string, args?: Record<string, unknown>): Promise<{ data: unknown; error: unknown }> => {
    if (fn === "room_marks_put") { put.push(...(args!.p_marks as unknown[])); return { data: { ok: true, took: (args!.p_marks as unknown[]).length, skipped: 0 }, error: null }; }
    if (fn === "room_marks") return { data: { ok: true, marks: rows }, error: null };
    return { data: null, error: { code: "PGRST202" } };
  });
  return { client: { rpc } as RpcClient, rpc, put };
}
const listen = (owner: string) => onRoomMark((who, id, mark) => { if (who === owner) noteMark(owner, id, mark); });

describe("a mark he makes goes to the server", () => {
  it("waits on this phone first, is sent, and only then comes off the list", async () => {
    listen("dave");
    markRoom("dave", M1, about, { star: "s1" });
    expect(marksWaiting("dave")).toBe(1);
    const s = server();
    expect(await syncRoomMarks(s.client, "dave")).toBe("synced");
    expect(s.put).toMatchObject([{ id: M1, star: "s1", pin: null, react: [] }]);
    expect(marksWaiting("dave")).toBe(0);
    expect(roomMarks("dave")[M1]?.star).toBe("s1");
  });
  it("what is sent is the mark and a time, never who said the message or a word of it", async () => {
    listen("dave");
    markRoom("dave", M1, about, { react: ["+1"] });
    const s = server();
    await syncRoomMarks(s.client, "dave");
    expect(Object.keys(s.put[0] as object).sort()).toEqual(["at", "id", "pin", "react", "star"]);
    expect(JSON.stringify(s.put)).not.toContain("A line in the Room");
  });
  it("with no signal it waits, and settles when the server answers", async () => {
    listen("dave");
    markRoom("dave", M1, about, { pin: "p1" });
    const down: RpcClient = { rpc: vi.fn(async () => { throw new Error("offline"); }) };
    expect(await syncRoomMarks(down, "dave")).toBe("later");
    expect(marksWaiting("dave")).toBe(1);
    expect(roomMarks("dave")[M1]?.pin).toBe("p1");
    const s = server();
    expect(await syncRoomMarks(s.client, "dave")).toBe("synced");
    expect(s.put).toMatchObject([{ id: M1, pin: "p1" }]);
    expect(marksWaiting("dave")).toBe(0);
  });
  it("a mark taken off is sent as taken off, so his other phone learns it", async () => {
    listen("dave");
    markRoom("dave", M1, about, { star: "s1" });
    markRoom("dave", M1, about, { star: undefined });
    expect(roomMarks("dave")[M1]).toBeUndefined();
    const s = server();
    await syncRoomMarks(s.client, "dave");
    expect(s.put).toMatchObject([{ id: M1, star: null, pin: null, react: [] }]);
  });
  it("a mark changed again while the first was on its way still waits", async () => {
    listen("dave");
    markRoom("dave", M1, about, { star: "s1" });
    const s = server();
    s.rpc.mockImplementationOnce(async () => { noteMark("dave", M1, { ...about, star: "s1", pin: "p2" }, new Date(Date.now() + 5)); return { data: { ok: true }, error: null }; });
    await syncRoomMarks(s.client, "dave");
    expect(marksWaiting("dave")).toBe(1);
  });
  it("a line that never reached the server has no id there, and is not sent", () => {
    noteMark("dave", "can-1735689600000", { ...about, star: "s" });
    expect(marksWaiting("dave")).toBe(0);
  });
});

describe("what this phone already held", () => {
  it("goes up once, the first time the server can take it, as older than anything made since", async () => {
    markRoom("dave", M1, about, { star: "s1" });   // nobody was listening: a mark from before this build
    expect(marksWaiting("dave")).toBe(0);
    const s = server();
    await syncRoomMarks(s.client, "dave");
    expect(s.put).toMatchObject([{ id: M1, star: "s1", at: new Date(0).toISOString() }]);
    s.put.length = 0;
    await syncRoomMarks(s.client, "dave");
    expect(s.put).toEqual([]);
    expect(roomMarks("dave")[M1]?.star, "and it is still here").toBe("s1");
  });
});

describe("what his other phone made", () => {
  it("is put into this one, named from the Room's own record", async () => {
    const s = server([row(M2, { star: "s9", react: ["+1"] })]);
    await syncRoomMarks(s.client, "dave");
    expect(roomMarks("dave")[M2]).toMatchObject({ star: "s9", react: ["+1"], who: "Duet", text: "From the other phone." });
  });
  it("a mark taken off there comes off here", async () => {
    markRoom("dave", M1, about, { star: "s1" });
    localStorage.setItem("jarvis.room.marks.up.v1:dave", "1");
    await syncRoomMarks(server([row(M1)]).client, "dave");
    expect(roomMarks("dave")[M1]).toBeUndefined();
  });
  it("never writes over a change made here that has not been sent yet", () => {
    const had = { [M1]: { ...about, pin: "mine" } };
    expect(mergeMarks(had, [row(M1, { star: "theirs" })], { [M1]: { at: "x" } })).toBe(had);
    expect(mergeMarks(had, [row(M1, { star: "theirs" })], {})[M1]).toMatchObject({ star: "theirs", who: "Dot" });
  });
  it("a mark this phone holds that the server never heard of is kept, and nothing changed is the same object", () => {
    const had = { [M1]: { ...about, star: "s1" } };
    expect(mergeMarks(had, [], {})).toBe(had);
    expect(mergeMarks(had, [row(M1, { star: "s1" })], {})).toBe(had);
    expect(mergeMarks(had, [row(M2, { pin: "p" })], {})[M1]).toEqual(had[M1]);
  });
  it("bringing one in is not a mark he made here: nothing is queued to go back", async () => {
    listen("dave");
    await syncRoomMarks(server([row(M2, { star: "s9" })]).client, "dave");
    expect(marksWaiting("dave")).toBe(0);
  });
});

describe("a server without 0113", () => {
  it("is asked once, and his marks are on this phone exactly as before", async () => {
    listen("dave");
    markRoom("dave", M1, about, { star: "s1" });
    const rpc = vi.fn(async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function" } }));
    expect(await syncRoomMarks({ rpc }, "dave")).toBe("off");
    expect(await syncRoomMarks({ rpc }, "dave")).toBe("off");
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(roomMarks("dave")[M1]?.star).toBe("s1");
    expect(marksWaiting("dave"), "kept, so it goes up the day the server can take it").toBe(1);
  });
  it("one account's marks are never sent as another's", async () => {
    listen("dave");
    markRoom("dave", M1, about, { star: "s1" });
    const s = server();
    await syncRoomMarks(s.client, "someone-else");
    expect(s.put).toEqual([]);
    expect(marksWaiting("dave")).toBe(1);
  });
});
