import { describe, expect, it } from "vitest";
import { longPaste, longPick, LONG_WORDS } from "./longPaste";

const words = (n: number, w = "season") => Array.from({ length: n }, () => w).join(" ");

describe("a long paste is kept and asked about", () => {
  it("says how long it is, what it looks like and how it opens, and asks", () => {
    const text = "Elite Squad Handbook\n" + words(6000), a = longPaste(text, text, "m1")!;
    expect(a.title).toBe("What Should I Do With This?");
    expect(a.lines).toEqual(["6,003 Words · A Document", "Opens With “Elite Squad Handbook”", "Nothing Was Saved or Done"]);
    expect(a.options.map((o) => o.label)).toEqual(["Save It as a Note", "Pull Out Tasks and Dates", "Tell Me What It Says"]);
    expect(JSON.stringify(a.options)).not.toContain("season season");
  });
  it("knows an email and a list when it sees one", () => {
    const mail = "From: Kim Lee\nSubject: January\n\n" + words(LONG_WORDS), list = Array.from({ length: 400 }, (_, i) => `- item ${i} of it`).join("\n");
    expect(longPaste(mail, mail, "m")!.lines[0]).toMatch(/An Email$/);
    expect(longPaste(list, list, "m")!.lines[0]).toMatch(/A List$/);
  });
  it("is not asked when he said what he wants, or when it is short", () => {
    const text = words(2000);
    expect(longPaste("turn this into tasks\n" + text, text, "m")).toBeNull();
    expect(longPaste(words(200), words(200), "m")).toBeNull();
  });
  it("reads back which one he tapped", () => {
    expect(longPick("pull:abc-1")).toEqual({ what: "pull", line: "abc-1" });
    expect(longPick("abc-1")).toBeNull();
  });
});
