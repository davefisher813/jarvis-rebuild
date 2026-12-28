// @vitest-environment jsdom
//
// A RETURN IS NOT A FRESH OPEN (line 25 of Dave's list of 26 December 2026; shell/lastPlace.ts). The store by itself: what is kept, for
// whom, for how long, and what counts as an explicit destination. The clock is handed in, read once from the real one and never written
// as a date. The shell's half is AppShell.return.test.tsx.
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RETURN_WINDOW_MS, addressAsks, destinationAsked, explicitDestinationAtBoot, forgetAsked, forgetPlaces, keepPlace, returnPlace } from "./lastPlace";

afterEach(() => { localStorage.clear(); forgetAsked(); });
const t0 = Date.now();
const MIN = 60_000;

describe("the place the phone keeps", () => {
  it("is returned to inside the window, with how far down he was", () => {
    keepPlace("u-a", { at: "place", key: "schedule" }, null, 340.4, t0);
    expect(returnPlace("u-a", t0 + 5 * MIN)).toEqual({ place: { at: "place", key: "schedule" }, scroll: 340, when: t0 });
    expect(returnPlace("u-a", t0 + RETURN_WINDOW_MS), "the last moment of the window").not.toBeNull();
  });

  it("is not returned to past the window, and the window is thirty minutes", () => {
    expect(RETURN_WINDOW_MS).toBe(30 * MIN);
    keepPlace("u-a", { at: "needs" }, null, 0, t0);
    expect(returnPlace("u-a", t0 + RETURN_WINDOW_MS + 1)).toBeNull();
    expect(returnPlace("u-a", t0 - MIN), "a clock set back is not a return either").toBeNull();
  });

  it("belongs to the account that left it: another account reads nothing, and neither does nobody", () => {
    keepPlace("u-a", { at: "place", key: "money" }, null, 0, t0);
    expect(returnPlace("u-b", t0)).toBeNull();
    expect(returnPlace(null, t0)).toBeNull();
    expect(returnPlace("u-a", t0)?.place).toEqual({ at: "place", key: "money" });
    keepPlace(null, { at: "needs" }, null, 0, t0);
    expect(Object.keys(localStorage).filter((k) => k.startsWith("jarvis.place.last.v1")), "one key, the one with the account in it").toEqual(["jarvis.place.last.v1:u-a"]);
  });

  it("keeps nothing for the main conversation: the next open is a fresh one", () => {
    keepPlace("u-a", { at: "place", key: "schedule" }, null, 0, t0);
    keepPlace("u-a", null, null, 0, t0 + MIN);
    expect(returnPlace("u-a", t0 + MIN)).toBeNull();
    expect(localStorage.getItem("jarvis.place.last.v1:u-a")).toBeNull();
  });

  it("carries the record whose page was open, and drops one it cannot name", () => {
    keepPlace("u-a", { at: "brain", key: "contacts" }, { kind: "person", id: "p1" }, 12, t0);
    expect(returnPlace("u-a", t0)?.record).toEqual({ kind: "person", id: "p1" });
    localStorage.setItem("jarvis.place.last.v1:u-a", JSON.stringify({ place: { at: "brain", key: "contacts" }, record: { kind: "sheet", id: "x" }, scroll: 0, when: t0 }));
    expect(returnPlace("u-a", t0)).toEqual({ place: { at: "brain", key: "contacts" }, scroll: 0, when: t0 });
  });

  it("a page this build does not have, or a kept value that is not one, is no place: the conversation", () => {
    const put = (v: unknown) => localStorage.setItem("jarvis.place.last.v1:u-a", typeof v === "string" ? v : JSON.stringify(v));
    for (const place of [{ at: "place", key: "tabbar" }, { at: "brain", key: "gone" }, { at: "setting", route: "nosuchpage" }, { at: "setting", route: "tour" }, { at: "list", key: "habits" }, { at: "chat" }, { at: "elsewhere" }, null, "schedule"]) {
      put({ place, scroll: 0, when: t0 });
      expect(returnPlace("u-a", t0), JSON.stringify(place)).toBeNull();
    }
    put("{not json");
    expect(returnPlace("u-a", t0)).toBeNull();
    put({ place: { at: "needs" }, scroll: 0 });
    expect(returnPlace("u-a", t0), "no time on it").toBeNull();
    put({ place: { at: "setting", route: "connections" }, scroll: "far", when: t0 });
    expect(returnPlace("u-a", t0)).toEqual({ place: { at: "setting", route: "connections" }, scroll: 0, when: t0 });
  });

  it("a sign-out forgets every account's place", () => {
    keepPlace("u-a", { at: "needs" }, null, 0, t0);
    keepPlace("u-b", { at: "room" }, null, 0, t0);
    localStorage.setItem("jarvis.sidebar.v1", "{}");
    forgetPlaces();
    expect(returnPlace("u-a", t0)).toBeNull();
    expect(returnPlace("u-b", t0)).toBeNull();
    expect(localStorage.getItem("jarvis.sidebar.v1"), "and nothing else").toBe("{}");
  });
});

describe("an explicit destination", () => {
  it("is any address that names somewhere: the capture link, an alert, a page of its own", () => {
    for (const href of ["https://app.test/capture?mode=voice", "https://app.test/capture", "https://app.test/?capture=voice", "https://app.test/?open=room", "https://app.test/?open=room&m=abc", "https://app.test/connect", "https://app.test/book/dave", "https://app.test/#access_token=x"])
      expect(addressAsks(href), href).toBe(true);
    for (const href of ["https://app.test/", "https://app.test", "https://app.test/index.html", "https://app.test/?", "https://app.test/#", ""])
      expect(addressAsks(href), href || "(none)").toBe(false);
  });

  it("is also anything that says so as the app opens, and the one check answers for both", () => {
    expect(explicitDestinationAtBoot("https://app.test/")).toBe(false);
    expect(explicitDestinationAtBoot("https://app.test/?open=hub")).toBe(true);
    destinationAsked();
    expect(explicitDestinationAtBoot("https://app.test/")).toBe(true);
  });
});

describe("how it is written", () => {
  const shell = readFileSync(join(process.cwd(), "src", "shell", "AppShell.tsx"), "utf8");
  it("the shell writes the place on a change and on hide, never from a scroll", () => {
    const calls = [...shell.matchAll(/keepPlace\(/g)];
    expect(calls.length, "one writer").toBe(1);
    const at = calls[0]!.index!;
    const effect = shell.slice(shell.lastIndexOf("useEffect(", at), shell.indexOf("}, [", at));
    expect(effect).toMatch(/visibilitychange/);
    expect(effect).toMatch(/pagehide/);
    expect(effect).not.toMatch(/"scroll"/);
  });
  it("the boot asks the one check before it puts him anywhere, on both of its ways in", () => {
    const asks = [...shell.matchAll(/if \(explicitDestinationAtBoot\(\)\) return null;/g)];
    expect(asks.length, "the boot's end and the late boot").toBe(2);
    for (const a of asks) expect(shell.indexOf("returnPlace(userId)", a.index!)).toBeGreaterThan(a.index!);
  });
});
