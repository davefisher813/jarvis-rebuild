// @vitest-environment jsdom
// BEHAVIOUR SUGGESTIONS (Dave's ruling, adopted 26 December 2026, relayed by Alfred: "at most one card at a natural seam, only with a real
// observation and its count; answers are Confirm, Dismiss, or Stop suggesting this kind; a confirmed suggestion becomes a user-owned preference
// behind the Settings 'correct me' door, scoped exactly as observed.").
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";

// The corrections are read from the phone's own event log; here they are handed in.
const h = vi.hoisted(() => ({ corrections: [] as { category: string; deltaMin: number; ts: number }[] }));
vi.mock("../today/planningPatterns", async (orig) => ({ ...(await orig<typeof import("../today/planningPatterns")>()), readDurationCorrections: () => h.corrections }));

import { NotesProvider, useOptionalStrands, useProfile } from "../data/NotesProvider";
import { DISMISS_DAYS, KIND_NAME, countWords, pickOne, readMemory, seenNow, stopped, type Seen, type SuggestMemory } from "./behaviour";
import Seam from "./SuggestionSeam";
import { rememberPrivateAreas } from "../categories/privateAreas";
// The page draws the section (today/QuietHome.tsx); here the same one stands in for it.
const SuggestionSeam = () => <Seam wrap={(line) => <section className="sect" id="noticed"><h2>Something I Noticed</h2>{line}</section>} />;
import WhatItRemembersPage from "../settings/WhatItRemembersPage";
import { todayISO } from "../tasks/grouping";

const NONE: SuggestMemory = { stopped: [], dismissed: {}, confirmed: [] };
const day = (ago: number) => todayISO(new Date(Date.now() - ago * 86_400_000));
const A: Seen = { id: "plan-dur-long-x", kind: "planning", count: 4, saw: "Work Tasks Run 25 Min Long" };
const B: Seen = { id: "heavy-1", kind: "weekday", count: 2, saw: "Mondays Run Heavy" };

describe("the rule: at most one, only what was counted", () => {
  it("picks one, never a queue, and nothing with a count under two", () => {
    expect(pickOne([A, B], NONE, day(0))).toBe(A);
    expect(pickOne([{ ...A, count: 1 }], NONE, day(0))).toBeNull();
    expect(pickOne([], NONE, day(0))).toBeNull();
  });
  it("a stopped kind is never offered, and the other kind still is", () => {
    expect(pickOne([A, B], stopped(NONE, "planning"), day(0))).toBe(B);
    expect(pickOne([A], stopped(NONE, "planning"), day(0))).toBeNull();
  });
  it("a dismissed one stays away for the stated days, and a confirmed one for good", () => {
    expect(pickOne([A], { ...NONE, dismissed: { [A.id]: day(DISMISS_DAYS - 1) } }, day(0))).toBeNull();
    expect(pickOne([A], { ...NONE, dismissed: { [A.id]: day(DISMISS_DAYS + 1) } }, day(0))).toBe(A);
    expect(pickOne([A], { ...NONE, confirmed: [A.id] }, day(0))).toBeNull();
  });
  it("a weekday is offered only when every answered evening of it was heavy, with that count; a streak is a state and never a preference", () => {
    // Six answered evenings, two of them the same weekday and both underwater.
    const d = new Date(); const iso = (back: number) => todayISO(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back));
    const checkin = Object.fromEntries([[iso(14), "under"], [iso(7), "under"], [iso(6), "ok"], [iso(5), "ok"], [iso(4), "ok"], [iso(3), "ok"]].map(([k, mood]) => [k, { mood }]));
    const seen = seenNow({ checkin, corrections: [], now: Date.now(), today: iso(0) });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.kind).toBe("weekday");
    expect(seen[0]!.count).toBe(2);
    expect(seen[0]!.saw).toMatch(/^\w+days Run Heavy$/);
    const streak = Object.fromEntries([iso(2), iso(1), iso(0)].map((k) => [k, { mood: "under" }]));
    expect(seenNow({ checkin: streak, corrections: [], now: Date.now(), today: iso(0) })).toEqual([]);
  });
  it("a private area is never suggested about: its numbers neither lead nor count", () => {
    const now = Date.now();
    const run = (category: string) => [1, 2, 3, 4].map((d) => ({ category, deltaMin: 25, ts: now - d * 86400000 }));
    // Named by nobody as private, the area's pattern is seen.
    rememberPrivateAreas([]);
    expect(seenNow({ checkin: undefined, corrections: run("area-quiet"), now, today: todayISO() }).map((x) => x.kind)).toEqual(["planning"]);
    // Marked private, the same numbers say nothing.
    rememberPrivateAreas([{ id: "area-quiet", data: { name: "Quiet", private: true } } as never]);
    expect(seenNow({ checkin: undefined, corrections: run("area-quiet"), now, today: todayISO() })).toEqual([]);
    rememberPrivateAreas([]);
  });
  it("says its count in words", () => { expect(countWords(4)).toBe("Seen 4 Times"); });
});

// The card, in the app: real stores, his own records.
describe("the one suggestion at the seam", () => {
  let strands!: ReturnType<typeof useOptionalStrands>, profile!: ReturnType<typeof useProfile>;
  const Grab = () => { strands = useOptionalStrands(); profile = useProfile(); return null; };
  const four = (times: number) => Array.from({ length: times }, (_, i) => ({ category: "work", deltaMin: 25, ts: Date.now() - i * 3_600_000 }));
  let n = 0, user = "";
  async function open(times = 4) {
    user = `u-suggest-${++n}`;
    h.corrections = four(times);
    return render(<NotesProvider userId={user}><Grab /><SuggestionSeam /></NotesProvider>);
  }
  beforeEach(() => { localStorage.clear(); h.corrections = []; });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("with nothing counted the section is not drawn at all", async () => {
    user = `u-suggest-${++n}`;
    const { container } = render(<NotesProvider userId={user}><SuggestionSeam /></NotesProvider>);
    await new Promise((r) => setTimeout(r, 30));
    expect(container.querySelector("#noticed")).toBeNull();
  });

  it("draws one line: what was counted, and the count", async () => {
    const { container } = await open(4);
    const line = await screen.findByText("Work Tasks Run 25 Min Long");
    expect(container.querySelectorAll("#noticed .hg-line")).toHaveLength(1);
    expect(line.closest(".hg-line")).toHaveTextContent("Seen 4 Times");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Something I Noticed");
  });

  it("the three answers are Confirm, Dismiss and Stop Suggesting This Kind, and no other", async () => {
    await open();
    fireEvent.click(await screen.findByText("Work Tasks Run 25 Min Long"));
    const sheet = within(document.querySelector<HTMLElement>(".sheet-scrim")!);
    expect([...document.querySelectorAll(".sheet-scrim .row[role='button'] .conn-name")].map((e) => e.textContent)).toEqual(["Confirm", "Dismiss", "Stop Suggesting This Kind"]);
    expect(sheet.getByText("Seen 4 Times")).toBeInTheDocument();
  });

  it("Confirm makes it his own preference, in the words he saw, and it is behind the correct-me door", async () => {
    const v = await open();
    fireEvent.click(await screen.findByText("Work Tasks Run 25 Min Long"));
    fireEvent.click(screen.getByText("Confirm"));
    await waitFor(async () => expect((await strands!.list()).map((s) => s.data.text)).toEqual(["Work Tasks Run 25 Min Long"]));
    await waitFor(() => expect(document.querySelector("#noticed")).toBeNull());
    expect(readMemory(user).confirmed).toHaveLength(1);
    // Scoped as observed: the one area's own corrections are its evidence, and nothing wider was written.
    expect((await strands!.list())[0]!.data.derivation).toBe("task_timing");
    v.rerender(<NotesProvider userId={user}><Grab /><WhatItRemembersPage onBack={() => {}} /></NotesProvider>);
    expect(await screen.findByText("Work Tasks Run 25 Min Long")).toBeInTheDocument();
  });

  it("Dismiss remembers nothing and takes the line away", async () => {
    await open();
    fireEvent.click(await screen.findByText("Work Tasks Run 25 Min Long"));
    fireEvent.click(screen.getByText("Dismiss"));
    await waitFor(() => expect(document.querySelector("#noticed")).toBeNull());
    expect(await strands!.list()).toEqual([]);
    expect(Object.keys(readMemory(user).dismissed)).toHaveLength(1);
  });

  it("Stop Suggesting This Kind stops the kind, and he can turn it back on behind the same door", async () => {
    await open();
    fireEvent.click(await screen.findByText("Work Tasks Run 25 Min Long"));
    fireEvent.click(screen.getByText("Stop Suggesting This Kind"));
    await waitFor(() => expect(readMemory(user).stopped).toEqual(["planning"]));
    expect(await strands!.list()).toEqual([]);
    cleanup();
    render(<NotesProvider userId={user}><SuggestionSeam /><WhatItRemembersPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText("Suggestions You Stopped");
    expect(document.querySelector("#noticed")).toBeNull();
    fireEvent.click(screen.getByText(KIND_NAME.planning));
    expect(readMemory(user).stopped).toEqual([]);
    expect(screen.queryByText("Suggestions You Stopped")).toBeNull();
  });

  it("with Keep Learning off nothing is suggested", async () => {
    user = `u-suggest-${++n}`;
    const v = render(<NotesProvider userId={user}><Grab /></NotesProvider>);
    await profile.save({ learning: false });
    h.corrections = four(4);
    v.rerender(<NotesProvider userId={user}><Grab /><SuggestionSeam /></NotesProvider>);
    await new Promise((r) => setTimeout(r, 40));
    expect(document.querySelector("#noticed")).toBeNull();
  });

  it("another account on the same phone has none of his answers", () => {
    localStorage.setItem("haigen.suggest.v1.u-a", JSON.stringify({ stopped: ["planning"], dismissed: {}, confirmed: [] }));
    expect(readMemory("u-a").stopped).toEqual(["planning"]);
    expect(readMemory("u-b")).toEqual({ stopped: [], dismissed: {}, confirmed: [] });
  });
});
