import { describe, expect, it } from "vitest";
import { placesSaid, pointed, pointsAt } from "./pointing";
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
describe("places in a list he was just shown, said as numbers", () => {
  const four = [line("list", [["task", "a"], ["task", "b"], ["task", "c"], ["task", "d"]]), { id: "u", data: { role: "user", text: "x", ts: "" } } as unknown as ChatMessage], say = (words: string, had: ChatMessage[] = four) => placesSaid(words, had).join(" / ");
  it.each([["cross off 1 and 3", "cross off numbers 1 and 3"], ["1 and 3 are done", "numbers 1 and 3 are done"], ["Cross off 1, 3 and 4.", "Cross off numbers 1 and 3 and 4"], ["1-3 are done", "numbers 1 and 2 and 3 are done"], ["1 through 3 are done", "numbers 1 and 2 and 3 are done"],
    ["all but 2 are done", "numbers 1 and 3 and 4 are done"], ["everything except the last one is done", "numbers 1 and 2 and 3 is done"], ["mark the first and the last done", "mark numbers 1 and 4 done"], ["2 is done", "number 2 is done"], ["#2 done", "number 2 is done"],
    ["do 2 and 3 tomorrow", "move numbers 2 and 3 to tomorrow"], ["1 and 4 friday", "move numbers 1 and 4 to friday"], ["move 2 to friday", "move number 2 to friday"], ["i did 1 and 4", "i did numbers 1 and 4"], ["1 is done but 2 isn't", "number 1 is done"],
    ["1 and 3 are done, move 2 to friday", "numbers 1 and 3 are done / move number 2 to friday"], ["cross off 1 and add eggs", "cross off number 1 / add eggs"]])("%s", (words, want) => { expect(say(words)).toBe(want); });
  it.each(["add 2 dozen eggs", "call Kim at 2", "move dinner to 2", "i need 2 or 3 cones", "do 2 loads of laundry tomorrow", "finish 2 chapters", "practice is at 5 and 6", "numbers 5 and 6 are done", "pay 40 to Marco", "get 2 and 3 quarters", "2", "what's 2?", "buy milk"])("leaves alone: %s", (words) => { expect(say(words)).toBe(words); });
  it("is nothing with no list on the screen, or with one thing on it", () => { expect(say("1 and 3 are done", [])).toBe("1 and 3 are done"); expect(say("cross off 1", [line("one", [["task", "a"]])])).toBe("cross off 1"); });
});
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
