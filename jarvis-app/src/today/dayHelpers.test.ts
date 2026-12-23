// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { EventItem } from "../schedule/types";
import { readDayOrder } from "./dayOrder";
import { imminentClash } from "./imminent";
import { markReviewed, reviewed } from "./reviewed";

const ev = (id: string, start: string, end?: string) => ({ id, data: { title: id, date: "x", start, ...(end ? { end } : {}) } }) as unknown as EventItem;
beforeEach(() => localStorage.clear());

describe("N1: an overlap leads Needs You only when it is close and certain", () => {
  it("names the two that overlap when the later one starts within two hours", () => {
    const c = imminentClash([ev("b", "10:30", "11:00"), ev("a", "10:00", "11:00")], "09:00");
    expect([c?.first.id, c?.second.id]).toEqual(["a", "b"]);
  });
  it("says nothing when it is far off, already started, back to back, or an event has no end", () => {
    const pair = [ev("a", "10:00", "11:00"), ev("b", "10:30", "11:00")];
    expect(imminentClash(pair, "08:00")).toBeNull();
    expect(imminentClash(pair, "10:31")).toBeNull();
    expect(imminentClash([ev("a", "10:00", "10:30"), ev("b", "10:30")], "10:00")).toBeNull();
    expect(imminentClash([ev("a", "10:00"), ev("b", "10:30")], "10:00")).toBeNull();
  });
});

describe("fine:2: the order of the sections", () => {
  it("never loses a section, whatever was saved", () => {
    expect(readDayOrder()).toEqual(["needs", "day", "brief", "away"]);
    localStorage.setItem("jarvis.day.order.v1", '["away","nonsense","away"]');
    expect(readDayOrder()).toEqual(["away", "needs", "day", "brief"]);
    localStorage.setItem("jarvis.day.order.v1", "{");
    expect(readDayOrder()).toHaveLength(4);
  });
});

describe("W1: reviewed marks", () => {
  it("belong to one person and stay within 200", () => {
    markReviewed("a", ["1"]);
    expect(reviewed("a").has("1")).toBe(true);
    expect(reviewed("b").size).toBe(0);
    expect(markReviewed("a", Array.from({ length: 300 }, (_, i) => "n" + i)).size).toBe(200);
  });
});
