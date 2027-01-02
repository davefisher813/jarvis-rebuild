import { describe, expect, it } from "vitest";
import { parseList, parsePaste } from "./deterministic";

const today = "2026-08-15", tomorrow = "2026-08-16";
const ctx = { categories: [{ id: "a", name: "Office" }, { id: "b", name: "Home" }], projects: [{ id: "p", title: "Harbour", category: "a" }] };

describe("a heading scopes rows, never the other way around", () => {
  it.each(["\n", "\r\n", "\u2028", "\u2029"])("a phone list separated by %j", (br) => {
    const list = ["Harbour items for today", "1. Supply order", "2) Check the roof and drain", "", "Another checklist (office):", "• Fresh paint", "– Clean brushes tomorrow", "- [ ] Timer #Home", "☐ Pick up lumber"].join(br);
    const got = parsePaste(list, today, ctx);
    expect(got.confident).toBe(true);
    expect(got.entities.map((e) => [e.kind, e.title, e.date, e.category, e.projectId])).toEqual([
      ["task", "Supply Order", today, "a", "p"], ["task", "Check the Roof and Drain", today, "a", "p"],
      ["task", "Fresh Paint", today, "a", undefined], ["task", "Clean Brushes", tomorrow, "a", undefined],
      ["task", "Timer", today, "b", undefined], ["task", "Pick Up Lumber", today, "a", undefined],
    ]);
  });
  it("keeps mixed plain and marked actions in their section, even actions about another list", () => {
    const got = parsePaste("Office tasks for today\nLearn the booking system\n- Print tickets\nAdd paper to the supply list\nCompare prices\n• Check receipts", today, ctx);
    expect(got.entities.map((e) => [e.kind, e.title, e.date, e.category])).toEqual(
      ["Learn the Booking System", "Print Tickets", "Add Paper to the Supply List", "Compare Prices", "Check Receipts"].map((title) => ["task", title, today, "a"]),
    );
  });
  it("distinguishes a request to make a list from an action containing the same words", () => {
    const got = parsePaste("Make a list for tomorrow:\nMake a shopping list\nBuy envelopes", today, ctx);
    expect(got.entities.map((e) => [e.title, e.date])).toEqual([["Make a Shopping List", tomorrow], ["Buy Envelopes", tomorrow]]);
  });
  it("ignores checked items even when one precedes bullets or the entire list is checked", () => {
    const list = "Office items\n☑ Sign the forms\n- [x] Pack boxes\n[ X ] Check dates";
    expect(parsePaste(list, today, ctx).entities).toEqual([]);
    expect(parsePaste(list + "\n- File receipts", today, ctx).entities).toEqual([
      expect.objectContaining({ kind: "task", title: "File Receipts", category: "a", heading: "Office items" }),
    ]);
  });
  it("keeps the project and area when a day sits on its own line", () => {
    const got = parseList("Harbour items #Office\nToday\nCall bank\nRead email", today, ctx);
    expect(got?.entities.map((e) => [e.date, e.category, e.projectId])).toEqual([[today, "a", "p"], [today, "a", "p"]]);
  });
  it("does not borrow the area of a project when the given area is unknown", () => {
    const got = parseList("Harbour items (Storage)\nGet boxes\nInspect equipment", today, ctx);
    expect(got?.entities.map((e) => [e.category, e.projectId])).toEqual([[undefined, undefined], [undefined, undefined]]);
  });
  it("honours explicit note instructions on individual rows and leaves ordinary actions alone", () => {
    const got = parsePaste("Office tasks\nNote the score\nTake a note that budget changed\nSave as note: New hours\nCheck timestamps", today, ctx);
    expect(got.entities).toMatchObject([
      { kind: "task", title: "Note the Score" }, { kind: "note", body: "Budget changed" }, { kind: "note", body: "New hours" }, { kind: "task", title: "Check Timestamps" },
    ]);
  });
  it("recognizes plain rows and a day stated once at the end", () => {
    const got = parsePaste("Draft minutes\nFuel receipts\nPostage stamps\nAll due tomorrow", today);
    expect(got.entities.map((e) => [e.kind, e.title, e.date])).toEqual([["task", "Draft Minutes", tomorrow], ["task", "Fuel Receipts", tomorrow], ["task", "Postage Stamps", tomorrow]]);
  });
  it("never borrows a name or creates a project to force a match", () => {
    const got = parseList("Harbour tasks (office)\n• Plumbing\n- Site check", today, { ...ctx, projects: [...ctx.projects, { id: "copy", title: "Harbour", category: "a" }] });
    expect(got?.entities.map((e) => e.projectId)).toEqual([undefined, undefined]);
    expect(got?.entities[0]).toMatchObject({ category: "a", heading: "Harbour tasks (office)" });
  });
  it("keeps separate dates and distinct kinds on mixed rows", () => {
    const got = parsePaste("Tomorrow:\n• buy pens\n• event: conference at 4pm\n• remind me at 8am to print maps\n• note: Red folder", today);
    expect(got.entities).toMatchObject([
      { kind: "task", date: tomorrow, title: "Buy Pens" },
      { kind: "event", date: tomorrow, title: "Conference", start: "16:00" },
      { kind: "task", title: "Print Maps", reminder: { time: "08:00", startDate: tomorrow } },
      { kind: "note", body: "Red folder" },
    ]);
  });
  it.each(["Note:", "Save this as a note:", "Please make this list one note", "Put this in my notes:"])("only an explicit note instruction keeps the whole body, %s", (lead) => {
    const body = "Packing list\n• red boots\n• green towel";
    expect(parsePaste(lead + "\n" + body, today).entities).toMatchObject([{ kind: "note", body }]);
  });
  it.each(["Compare these:\n- Print forms\n- Read manuals", "Subject: Schedule\nMake copies\nCall everyone", "The sun was up.\nIt was a long day.", "What should I do?\n- Buy rice\n- Order bread"])("leaves non-lists to their own readers, %s", (line) => expect(parseList(line, today)).toBeNull());
});
