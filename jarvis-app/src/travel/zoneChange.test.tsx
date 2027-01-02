// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Store, InMemoryAdapter } from "@core";
import { NotesProvider } from "../data/NotesProvider";
import { calendarZone, calendarZoneSettled, noteZone, settleCalendarZone, zoneAccount, zoneOwed, zoneTold, zoneUntold, SETTING_CALENDAR_ZONE, type ZoneAccount } from "./calendarZone";
import { watchZone } from "./useZoneWatch";
import ZoneNotice, { ZONE_DOOR, zoneSays } from "./ZoneNotice";

// WHEN THE PHONE'S ZONE IS NOT THE ONE HE LAST USED THE APP IN (the travel pass): one alert line on Needs You, in his words, once per
// change, never a card and never in the conversation. And the calendar's own zone, settled once and the same on every phone of his.
const NY = "America/New_York", LA = "America/Los_Angeles", TOKYO = "Asia/Tokyo";
const home = process.env.TZ;
const fly = (zone: string) => { process.env.TZ = zone; };
const front = () => act(() => { document.dispatchEvent(new Event("visibilitychange")); });

beforeEach(() => { localStorage.clear(); fly(NY); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); if (home === undefined) delete process.env.TZ; else process.env.TZ = home; });

describe("the change he is owed a word about", () => {
  it("the first time the app is used is no change, and neither is staying put", () => {
    expect(noteZone("u")).toBeNull();
    expect(noteZone("u")).toBeNull();
    expect(zoneOwed("u")).toBeNull();
  });
  it("a new zone is one change, said until he has been told, and then not again", () => {
    noteZone("u");
    fly(LA);
    expect(noteZone("u")).toEqual({ from: NY, to: LA });
    expect(noteZone("u")).toEqual({ from: NY, to: LA });
    expect(zoneOwed("u")).toEqual({ from: NY, to: LA });
    zoneTold("u");
    expect(zoneOwed("u")).toBeNull();
    expect(noteZone("u")).toBeNull();
  });
  it("a second leg before he looked is still one line, for where the phone is now; home again before he looked is nothing", () => {
    noteZone("u");
    fly(LA); noteZone("u");
    fly(TOKYO);
    expect(noteZone("u")).toEqual({ from: NY, to: TOKYO });
    fly(NY);
    expect(noteZone("u")).toBeNull();
    expect(zoneOwed("u")).toBeNull();
  });
  it("told in Los Angeles, the flight home is a change of its own", () => {
    noteZone("u"); fly(LA); noteZone("u"); zoneTold("u");
    fly(NY);
    expect(noteZone("u")).toEqual({ from: LA, to: NY });
  });
  it("it is kept per account: another person on this phone is owed nothing of his", () => {
    noteZone("u"); fly(LA); noteZone("u");
    expect(zoneOwed("someone-else")).toBeNull();
    expect(noteZone("someone-else")).toBeNull();
    expect(zoneOwed("u")).toEqual({ from: NY, to: LA });
  });
});

describe("the line on Needs You", () => {
  const page = (onFullDay = vi.fn()) => { render(<NotesProvider userId="u" store={new Store(new InMemoryAdapter())}><ZoneNotice onFullDay={onFullDay} /></NotesProvider>); return onFullDay; };

  it("says nothing while the phone is where he last used the app", () => {
    page();
    expect(document.querySelector("[data-zone]")).toBeNull();
  });

  it("says it in his words, in the one alert shape, with the door to Full Day, when the phone has moved", () => {
    noteZone("u"); fly(LA);
    page();
    expect(zoneSays(LA)).toBe("Your Phone Is on Pacific Time · Times Are Shown There");
    const line = document.querySelector<HTMLElement>("[data-zone]")!;
    expect(line.textContent).toContain("Your Phone Is on Pacific Time");
    expect(line.textContent).toContain("Times Are Shown There");
    expect(line.className).toContain("email-note quiet");
    expect(line.className).toContain("swipe-away");
    expect(line.querySelector(".core-line-glyph")).toBeTruthy();
    expect(line.getAttribute("role")).toBe("status");
    // One line: no card, no question, one action.
    expect(document.querySelectorAll("[data-zone]").length).toBe(1);
    expect(line.querySelectorAll("button.quiet-action").length).toBe(1);
    expect(screen.getByRole("button", { name: ZONE_DOOR })).toBeTruthy();
  });

  it("its door opens Full Day and that is the telling: it is not said again", () => {
    noteZone("u"); fly(LA);
    const full = page();
    fireEvent.click(screen.getByRole("button", { name: ZONE_DOOR }));
    expect(full).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-zone]")).toBeNull();
    expect(zoneOwed("u")).toBeNull();
  });

  it("swiped away by a slip, Undo owes him the word again, and not once the phone has moved on", () => {
    noteZone("u"); fly(LA); noteZone("u");
    const change = zoneOwed("u")!;
    zoneTold("u");
    zoneUntold("u", change);
    expect(zoneOwed("u")).toEqual(change);
    zoneTold("u");
    zoneUntold("u", { ...change, to: "Europe/Paris" });
    expect(zoneOwed("u")).toBeNull();
  });
  it("swiped away it is gone for this change, even after the day a notice usually comes back in, and the next change says it again", async () => {
    noteZone("u"); fly(LA);
    page();
    fireEvent.click(document.querySelector<HTMLElement>("[data-zone] .swipe-away-key")!);
    await waitFor(() => expect(document.querySelector("[data-zone]")).toBeNull());
    expect(zoneOwed("u")).toBeNull();
    cleanup();
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(Date.now() + 3 * 86_400_000);
    page();
    expect(document.querySelector("[data-zone]")).toBeNull();
    vi.useRealTimers();
    cleanup();
    fly(TOKYO);
    noteZone("u");
    page();
    expect(document.querySelector("[data-zone]")!.textContent).toMatch(/Your Phone Is on Japan .*Time/);
  });

  it("appears on a page already open when the phone comes back to the front in a new zone", () => {
    const stop = watchZone("u", { account: null });
    page();
    expect(document.querySelector("[data-zone]")).toBeNull();
    fly(LA);
    front();
    expect(document.querySelector("[data-zone]")!.textContent).toContain("Pacific Time");
    stop();
  });
});

describe("the server is told where he is the moment the phone moves", () => {
  it("hands the new zone on once per move, and never while the app is hidden", () => {
    const moved = vi.fn();
    const stop = watchZone("u", { account: null, moved });
    front();
    expect(moved).not.toHaveBeenCalled();
    fly(LA);
    const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    front();
    expect(moved).not.toHaveBeenCalled();
    hidden.mockRestore();
    front(); front();
    expect(moved.mock.calls).toEqual([[LA]]);
    fly(NY);
    act(() => { window.dispatchEvent(new Event("focus")); });
    expect(moved.mock.calls).toEqual([[LA], [NY]]);
    stop();
    fly(TOKYO); front();
    expect(moved).toHaveBeenCalledTimes(2);
  });
});

describe("the zone his calendar is written in", () => {
  const account = (has: string | null | undefined, reach = true): ZoneAccount & { held: string | null | undefined; claims: string[] } => {
    const a = {
      held: has, claims: [] as string[],
      read: async () => (reach ? a.held : undefined),
      claim: async (zone: string) => { if (!reach) return undefined; a.claims.push(zone); if (!a.held) a.held = zone; return a.held ?? undefined; },
    };
    return a;
  };

  it("until it is settled every clock is the phone's own", () => {
    expect(calendarZoneSettled("u")).toBe(false);
    expect(calendarZone("u")).toBe(NY);
    fly(LA);
    expect(calendarZone("u")).toBe(LA);
  });
  it("an account with none takes this phone's, once, and it does not move when the phone does", async () => {
    const a = account(null);
    expect(await settleCalendarZone("u", a)).toBe(NY);
    expect(a.claims).toEqual([NY]);
    fly(LA);
    expect(await settleCalendarZone("u", a)).toBe(NY);
    expect(calendarZone("u")).toBe(NY);
    expect(a.claims).toEqual([NY]);
  });
  it("a second phone, opened somewhere else, reads the calendar by the first phone's zone", async () => {
    const a = account(NY);
    fly(TOKYO);
    expect(await settleCalendarZone("u", a)).toBe(NY);
    expect(a.claims).toEqual([]);
    expect(calendarZone("u")).toBe(NY);
  });
  it("two phones settling at the same moment end on one zone: the one the account took first", async () => {
    const a = account(null);
    a.claim = async () => { a.held = LA; return LA; };
    expect(await settleCalendarZone("u", a)).toBe(LA);
    expect(calendarZone("u")).toBe(LA);
  });
  it("an account that cannot be reached settles nothing, and neither does a phone with no account", async () => {
    expect(await settleCalendarZone("u", account(null, false))).toBeNull();
    expect(await settleCalendarZone("u", null)).toBeNull();
    expect(calendarZoneSettled("u")).toBe(false);
  });
  it("the account's side is one row of his settings, written only where there is none", async () => {
    const rows = new Map<string, unknown>(), calls: string[] = [];
    const client = { from: (table: string) => {
      const q = { key: "" };
      const b = {
        select: () => b, eq: (col: string, v: string) => { if (col === "key") q.key = v; return b; },
        maybeSingle: async () => ({ data: rows.has(q.key) ? { value: rows.get(q.key) } : null, error: null }),
        upsert: async (row: { key: string; value: unknown; owner_id: string }, opts: { onConflict: string; ignoreDuplicates: boolean }) => {
          calls.push(`${table}:${row.owner_id}:${row.key}:${opts.onConflict}:${opts.ignoreDuplicates}`);
          if (!rows.has(row.key)) rows.set(row.key, row.value);
          return { error: null };
        },
      };
      return b;
    } };
    const a = zoneAccount(client as never, "u")!;
    expect(await a.read()).toBeNull();
    expect(await a.claim(NY)).toBe(NY);
    expect(await a.claim(LA)).toBe(NY);
    expect(calls[0]).toBe(`scalar_setting:u:${SETTING_CALENDAR_ZONE}:owner_id,key:true`);
    expect(zoneAccount(null, "u")).toBeNull();
  });
});
