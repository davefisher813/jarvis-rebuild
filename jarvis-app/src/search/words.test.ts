import { describe, expect, it } from "vitest";
import { filterWords, placesFor } from "./words";

describe("search in the menu and on a list", () => {
  const pages = [{ label: "All Tasks" }, { label: "Finances", also: "money bills" }, { label: "Email" }, { label: "AI Hub" }];
  it("finds a page or its alias in any order, with one slip, and keeps AI ahead of Email", () => {
    expect(placesFor(pages, "tasks all")).toEqual([pages[0]]);
    expect(placesFor(pages, "finnaces")).toEqual([pages[1]]);
    expect(placesFor(pages, "bills money")).toEqual([pages[1]]);
    expect(placesFor(pages, "ai")[0]).toBe(pages[3]);
  });
  it("requires every word on the same record and only falls back when nothing fits", () => {
    const list = ["Weekly groceries", "Weekly team meeting", "Pay the card", "Buy a cart", "Invoice 1234"];
    const search = (q: string) => filterWords(list, q, (s) => s);
    expect(search("grocries weekly")).toEqual([list[0]]);
    expect(search("groceries meeting")).toEqual([]);
    expect(search("card")).toEqual([list[2]]);
    expect(search("1235")).toEqual([]);
  });
});
