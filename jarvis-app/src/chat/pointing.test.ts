import { describe, expect, it } from "vitest";
import { pointed, pointsAt } from "./pointing";
import type { ChatMessage } from "./ChatService";

const at = (words: string, n = 4) => { const p = pointsAt(words, n); return p === null ? "name" : p.map((i) => i + 1).join(",") || "nothing"; };
describe("words that point", () => {
  it.each([
    ["the first two", "1,2"], ["the first one", "1"], ["the second task", "2"], ["the last one", "4"], ["the last two", "3,4"], ["the third", "3"], ["first and third", "1,3"], ["the first, second and fourth", "1,2,4"],
    ["number 2", "2"], ["#3", "3"], ["numbers 2 and 3", "2,3"], ["1 and 3", "1,3"], ["all of them", "1,2,3,4"], ["those", "1,2,3,4"], ["all four", "1,2,3,4"], ["both", "nothing"], ["the 2nd one", "2"], ["the top one", "1"],
    ["the fifth one", "nothing"], ["it", "nothing"], ["the first couple", "1,2"], ["the second to last one", "3"],
    ["that second one", "2"], ["this third task", "3"], ["that last one", "4"], ["the one at #2", "2"],
    ["that 9th one", "nothing"], ["the other one", "nothing"], ["that second opinion", "name"],
    ["milk", "name"], ["the plumber", "name"], ["two", "name"], ["5", "name"], ["the first aid kit", "name"], ["the last invoice from Kim", "name"], ["all my tasks", "name"],
  ])("%s", (words, want) => { expect(at(words)).toBe(want); });
  it("reads one thing for it, and two for both", () => { expect(at("it", 1)).toBe("1"); expect(at("that one", 1)).toBe("1"); expect(at("both", 2)).toBe("1,2"); });
});

const line = (id: string, refs: [string, string][], extra: object = {}): ChatMessage => ({ id, data: { role: "jarvis", text: id, ts: "", provenance: { kind: "records", refs: refs.map(([kind, x]) => ({ kind, id: x, label: x })), ...extra } } }) as unknown as ChatMessage;
describe("what they point at", () => {
  const list = line("list", [["task", "a"], ["task", "b"], ["task", "c"]]), one = line("one", [["event", "e"]]);
  const his = { id: "u", data: { role: "user", text: "and after that", ts: "" } } as unknown as ChatMessage;
  it("is the newest of its kind, and a list for a place in a list", () => {
    expect(pointed("the second one", [list, his, one], ["task"])!.map((r) => r.id)).toEqual(["b"]);
    expect(pointed("it", [list, his, one], ["task", "event"])!.map((r) => r.id)).toEqual(["e"]);
    expect(pointed("the second one", [list, his, one], ["task", "event"])!.map((r) => r.id)).toEqual(["b"]);
  });
  it("takes everything said back to one line of his as one list, a thing saved on each line, and all of a longer list than it drew", () => {
    const three = [line("1", [["task", "a"]]), line("2", [["task", "b"]]), line("3", [["task", "c"]])];
    expect(pointed("the first two", [one, his, ...three], ["task"])!.map((r) => r.id)).toEqual(["a", "b"]);
    const long = line("long", [["task", "a"]], { shown: ["a", "b", "c", "d", "e"].map((id) => ({ kind: "task", id, label: id })) });
    expect(pointed("the fifth one", [long], ["task"])!.map((r) => r.id)).toEqual(["e"]);
  });
  it("is nothing when it is not known, and never something undone", () => {
    expect(pointed("it", [list], ["task"])).toEqual([]);
    expect(pointed("it", [line("gone", [["task", "x"]], { ask: { state: "undone" } })], ["task"])).toEqual([]);
    expect(pointed("the plumber", [list], ["task"])).toBeNull();
  });
});
