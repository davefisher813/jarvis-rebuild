// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { opensOnNewest, resetDayOpen } from "./dayOpen";

const at = (day: string) => new Date(day + "T12:00:00").toISOString();
beforeEach(() => { localStorage.clear(); resetDayOpen(); });

it("the day's first opening stands on the day; a later one, with something said today, on the newest message", () => {
  expect(opensOnNewest(at("2030-05-06"), "2030-05-06")).toBe(false);
  // Back from a place in the same visit: his place is kept.
  expect(opensOnNewest(at("2030-05-06"), "2030-05-06")).toBe(false);
  resetDayOpen();
  expect(opensOnNewest(at("2030-05-06"), "2030-05-06")).toBe(true);
  resetDayOpen();
  expect(opensOnNewest(at("2030-05-06"), "2030-05-07")).toBe(false);
});
it("with nothing said today it still opens on the day", () => {
  opensOnNewest(at("2030-05-05"), "2030-05-06"); resetDayOpen();
  expect(opensOnNewest(at("2030-05-05"), "2030-05-06")).toBe(false);
});
