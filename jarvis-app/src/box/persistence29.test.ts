// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { BoxStorageError, keepBox, readBox } from "./keep";
import { bringOver, forgetSaying, saying, sayNext, setSaying } from "./saying";

it("a refused outbox write never consumes the draft or starts an unsaved turn", () => {
  const key = "chat:blocked";
  keepBox(key, { text: "one two", files: [] });
  const fail = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  try {
    expect(() => sayNext(key, { text: "one two" }, undefined, true)).toThrow(BoxStorageError);
    expect(readBox(key).text).toBe("one two");
    expect(saying(key)).toEqual([]);
  } finally { fail.mockRestore(); }
});
it("a late refusal survives closing the app without replacing the next draft", () => {
  const key = "chat:two";
  const a = sayNext(key, { text: "A" }, undefined, true);
  setSaying(key, a.id, "saving");
  keepBox(key, { text: "B", files: [] });
  setSaying(key, a.id, "failed");
  forgetSaying();
  expect(readBox(key).text).toBe("B");
  expect(saying(key)).toMatchObject([{ id: a.id, text: "A", state: "failed" }]);
});
it("a parked line remains recoverable if the destination already has a draft", () => {
  const key = "chat:old";
  localStorage.setItem("jarvis.chat.parked.v1:old", JSON.stringify({ text: "older" }));
  keepBox(key, { text: "newer", files: [] });
  bringOver("old", key);
  expect(readBox(key).text).toBe("newer");
  keepBox(key, { text: "", files: [] });
  bringOver("old", key);
  expect(readBox(key).text).toBe("older");
});
