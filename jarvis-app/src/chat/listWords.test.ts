import { describe, expect, it } from "vitest";
import { onLines } from "../paste/listRows";
import { parseList, sureTask } from "../paste/deterministic";
import type { ChatMessage } from "./ChatService";
import { apart, offeredIn, saysApart, saysOne, takes } from "./listFollow";
import { stopsAtLines } from "./stops";

// A LIST, HOWEVER IT COMES (2 January 2027): on one line, with plain new lines, with lines under a line, or on the screen already and only pointed at.
const TODAY = "2026-12-26", CTX = { now: "17:45" };
const titles = (t: string) => parseList(t, TODAY, CTX)?.entities.map((e) => e.title);

describe("a list on one line", () => {
  it("numbered, dotted or after what it is a list of", () => {
    expect(onLines("1. Buy cones 2. Call the printer 3. Order jerseys", false, sureTask)).toBe("1. Buy cones\n2. Call the printer\n3. Order jerseys");
    expect(onLines("groceries: eggs, bread and chicken", false, sureTask)).toBe("groceries:\n- eggs\n- bread\n- chicken");
    expect(onLines("Buy cones \u2022 Call the printer \u2022 Order jerseys", false, sureTask)).toBe("- Buy cones\n- Call the printer\n- Order jerseys");
  });
  it("three jobs with commas are one list when somebody else wrote them, and his own sentence when he did", () => {
    expect(onLines("buy cones, call the printer, order jerseys", true, sureTask)).toBe("- buy cones\n- call the printer\n- order jerseys");
    expect(onLines("buy cones, call the printer, order jerseys", false, sureTask)).toBeNull();
  });
  it("is not a sentence with numbers, a colon or a dash in it", () => {
    for (const t of ["call the printer at 2. it closes at 3.", "dinner with Marco: bring the cones", "practice 5-7 tuesday", "note: the gate code is 4432, 5512 and 1120", "version 1.2 is out"]) expect(onLines(t, false, sureTask), t).toBeNull();
  });
});

describe("the lines of a list", () => {
  it("what stands under a line is about it, and never a task of its own", () => {
    const got = parseList("- Call the printer\n  - the rush order\n  - 555-201-9999\n- Buy cones", TODAY, CTX)?.entities;
    expect(got?.map((e) => e.title)).toEqual(["Call the Printer", "Buy Cones"]);
    expect(got?.[0]?.heading).toContain("the rush order");
    expect(titles("call the printer\n555-201-9999\nbuy cones")).toEqual(["Call the Printer", "Buy Cones"]);
  });
  it("under Reminders they ring, and under what he spent they are money", () => {
    expect(parseList("Reminders:\n- take meds at 8am\n- call mom at 5pm", TODAY, CTX)?.entities.every((e) => !!e.reminder)).toBe(true);
    expect(parseList("spent today:\ngas 40\nlunch 12\ncones 45", TODAY, CTX)?.entities.map((e) => [e.expense?.amountCents, e.expense?.merchant])).toEqual([[4000, "Gas"], [1200, "Lunch"], [4500, "Cones"]]);
    expect(parseList("practice 40\ngame 60", TODAY, CTX)?.entities.some((e) => !!e.expense) ?? false).toBe(false);
  });
  it("a new line he typed is a stop, and a line that goes on is not", () => {
    expect(stopsAtLines("move dinner with Marco to 8pm\nbuy cones")).toMatch(/8pm[.,;]\s*\n?\s*buy cones/);
    expect(titles("buy milk\ncall mom")).toEqual(["Buy Milk", "Call Mom"]);
  });
});

const ai = (text: string): ChatMessage => ({ id: "m1", createdAt: "", updatedAt: "", data: { type: "chat_message", role: "jarvis", text, ts: "2026-12-26T17:45:00Z", provenance: { kind: "ai" } } }) as unknown as ChatMessage;
const ROWS = ["Call the printer", "Buy cones", "Order jerseys", "Email the parents"];
const take = (line: string, asked = true) => takes(line, TODAY, { rows: ROWS, asked });

describe("a list that is on the screen", () => {
  it("is what the AI listed, each thing without what it says about it", () => {
    expect(offeredIn([ai("Here is what is left:\n1. **Call the printer**: they close at 3\n2. Buy cones \u2013 you're down to four\n3. Order jerseys\nWant me to add them?")])).toMatchObject({ rows: ["Call the printer", "Buy cones", "Order jerseys"], asked: true });
    expect(offeredIn([ai("You have practice at 6.")])).toBeNull();
  });
  it("all of it, some of it, or all but one", () => {
    expect(take("add them all", false)).toEqual({ indices: [0, 1, 2, 3] });
    expect(take("yes")).toEqual({ indices: [0, 1, 2, 3] });
    expect(take("yes", false)).toBeNull();
    expect(take("add the first two", false)).toMatchObject({ indices: [0, 1] });
    expect(take("just the printer", false)).toEqual({ indices: [0] });
    expect(take("the cones and the jerseys")).toEqual({ indices: [1, 2] });
    expect(take("add them but not the jerseys", false)).toEqual({ indices: [0, 1, 3] });
    expect(take("all except the last one", false)).toEqual({ indices: [0, 1, 2] });
  });
  it("a new thing is not one of them", () => { for (const t of ["buy milk", "call mom tomorrow", "what time is practice"]) expect(take(t, false), t).toBeNull(); });
  it("how many of it he wants is never the name of a task", () => {
    for (const t of ["separate tasks", "make them separate", "as two tasks", "all six separate"]) expect(saysApart(t), t).toBe(true);
    for (const t of ["make it one task", "just one task"]) expect(saysOne(t), t).toBe(true);
    for (const t of ["buy cones", "one task left", "separate the laundry"]) expect(saysApart(t) || saysOne(t), t).toBe(false);
  });
  it("one thing said as several comes apart, each with what it is for", () => {
    expect(apart("cones and jerseys for opening day")).toEqual(["cones for opening day", "jerseys for opening day"]);
    expect(apart("buy milk, eggs and bread")).toEqual(["buy milk", "buy eggs", "buy bread"]);
    expect(apart("call the printer")).toBeNull();
  });
});
