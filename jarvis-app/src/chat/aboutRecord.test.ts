// @vitest-environment jsdom
import { expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { askAbout, clearAbout, readAbout, useAboutAsks, useAboutRecord } from "./aboutRecord";

const HENRY = { kind: "task", id: "t1", label: "Call Henry" };

it("reads the first word that stands for the record, and leaves times and plain lines alone", () => {
  expect(readAbout("move it to Friday", HENRY)).toBe("move Call Henry to Friday");
  expect(readAbout("complete this task", HENRY)).toBe("complete Call Henry");
  expect(readAbout("what's on this week?", HENRY)).toBe("what's on this week?");
  expect(readAbout("Buy milk", HENRY)).toBe("Buy milk");
  expect(readAbout("move it to Friday", null)).toBe("move it to Friday");
});

it("belongs to the person who asked, lasts until it is taken off, and every ask is counted", () => {
  const mine = renderHook(() => useAboutRecord("me")), theirs = renderHook(() => useAboutRecord("them")), asks = renderHook(() => useAboutAsks());
  const before = asks.result.current;
  act(() => askAbout("me", HENRY));
  expect(mine.result.current?.label).toBe("Call Henry");
  expect(theirs.result.current).toBeNull();
  expect(asks.result.current).toBe(before + 1);
  act(() => clearAbout());
  expect(mine.result.current).toBeNull();
});
