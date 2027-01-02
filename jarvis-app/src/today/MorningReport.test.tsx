// @vitest-environment jsdom
// THE MORNING REPORT ON NEEDS YOU (migration 0114; his picks K1 to K5): where it stands, that opening it is the acknowledgment, what is under
// it, where each unresolved thing goes, the setting beside the page's own controls, and that a server with no 0114 draws none of it.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({ answer: null as unknown, missing: false, calls: [] as { fn: string; args: unknown }[], ackOk: true }));
vi.mock("../auth/supabaseClient", () => ({ supabase: { rpc: async (fn: string, args: Record<string, unknown>) => {
  h.calls.push({ fn, args });
  if (h.missing) return { data: null, error: { code: "PGRST202" } };
  if (fn === "digest_today") return { data: h.answer, error: null };
  if (fn === "digest_ack") { if (h.ackOk) { const a = h.answer as { report: { acknowledged_at: string | null; paused: boolean }; paused: boolean }; a.report.acknowledged_at = new Date().toISOString(); a.report.paused = false; a.paused = false; } return { data: { ok: h.ackOk, acknowledged: 1 }, error: null }; }
  if (fn === "digest_set") { const a = h.answer as { rule: { on: boolean; at: string } }; a.rule.on = args.p_on as boolean; if (args.p_at) a.rule.at = args.p_at as string; return { data: { ok: true, rule: a.rule }, error: null }; }
  return { data: null, error: { code: "404" } };
} } }));
vi.mock("./Remodel", () => ({ HomeDoor: ({ children, onClick, left }: { children: unknown; onClick: () => void; left?: number }) => <button className="hg-line hg-line-door" onClick={onClick}>{children as never}{left ? <span className="detail">{left} More</span> : null}</button> }));

import { MorningReport, MorningReportSetting } from "./MorningReport";
import { holdDigest, hearOpened, openReport } from "./digest";
import { clearOwedThing, oweThing, owedThing } from "../push/pingOwed";
import { resetToasts } from "../shared/toast";

const now = new Date();
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const F = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1", Q = "dddddddd-dddd-4ddd-8ddd-ddddddddddd2", R = "dddddddd-dddd-4ddd-8ddd-ddddddddddd3", D = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const full = (over: Record<string, unknown> = {}, rule: Record<string, unknown> = {}) => ({ ok: true, paused: false, rule: { on: true, at: "07:00", tz: "America/New_York", live: true, push: true, ...rule },
  report: { id: D, day: iso(now), due_at: now.toISOString(), state: "built", acknowledged_at: null, paused: false, count: 5, more: 2,
    changes: [
      { seq: 9, kind: "checkpoint", summary: "Sent the draft over", who: "Dot", at: now.toISOString(), work_id: "w1", work_title: "the bus booking" },
      { seq: 8, kind: "status", summary: "Started the job", who: "Dot", at: now.toISOString(), work_id: null, work_title: null },
      { seq: 7, kind: "artifact", summary: "Saved the notes", who: "Duet", at: now.toISOString(), work_id: "w2", work_title: "trip notes" },
    ],
    issues: [
      { is: "flag", id: F, kind: "stalled", subject: "w1", who: "Dot", work_id: "w1", work_title: "the bus booking", raised_at: now.toISOString(), acknowledged_at: null },
      { is: "question", id: Q, title: "Which venue?" },
      { is: "request", id: R, who: "Duet", title: "Add a task" },
    ], ...over } });
const acks = () => h.calls.filter((c) => c.fn === "digest_ack").length;
const hub = vi.fn();
const draw = () => render(<><div className="app-scroll"><button className="hg-line" data-about={`question:${Q}`}>Which venue?</button><MorningReport owner="user-1" hub={hub} /></div><MorningReportSetting owner="user-1" /></>);
const head = () => screen.findByRole("button", { name: /Your Morning Report/ });

beforeEach(() => { h.answer = full(); h.missing = false; h.calls.length = 0; h.ackOk = true; hub.mockClear(); clearOwedThing(); holdDigest("user-1", null); });
afterEach(() => { cleanup(); resetToasts(); clearOwedThing(); });

describe("the report, where While You Were Away stands", () => {
  it("is one line with its day and what it holds, folded, and reading it acknowledges nothing", async () => {
    draw();
    const line = await head();
    expect(line.textContent).toContain("Today");
    expect(line.textContent).toContain("5 Changes");
    expect(line.textContent).toContain("3 Need You");
    expect(line.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Sent the draft over")).toBeNull();
    expect(acks()).toBe(0);
  });
  it("OPENING IT IS THE ACKNOWLEDGMENT: one tap tells the server, once, and whoever listens hears it", async () => {
    const heard = vi.fn(); const stop = hearOpened(heard);
    draw();
    fireEvent.click(await head());
    await waitFor(() => expect(acks()).toBe(1));
    await waitFor(() => expect(heard).toHaveBeenCalledTimes(1));
    expect(h.calls.find((c) => c.fn === "digest_ack")!.args).toEqual({ p_how: "opened" });
    // Folding it and opening it again says nothing more to the server.
    fireEvent.click(await head()); fireEvent.click(await head());
    expect(acks()).toBe(1);
    stop();
  });
  it("K3: under it, the three newest changes with what each belongs to, how many more, and every unresolved thing", async () => {
    draw();
    fireEvent.click(await head());
    const first = (await screen.findByText("Sent the draft over")).closest("button")!;
    expect(first.textContent).toContain("Dot");
    expect(first.textContent).toContain("The Bus Booking");
    expect(screen.getByText("Started the job")).toBeTruthy();
    expect(screen.getByText("Saved the notes")).toBeTruthy();
    expect(screen.getByText("All Changes on Assistants").closest("button")!.textContent).toContain("2 More");
    expect([...document.querySelectorAll("[data-digest-issue]")].map((e) => e.getAttribute("data-digest-issue"))).toEqual([`flag:${F}`, `question:${Q}`, `request:${R}`]);
    expect(screen.getByText("Dot Stopped Making Progress")).toBeTruthy();
  });
  it("a change opens Assistants, where its job stands", async () => {
    draw();
    fireEvent.click(await head());
    fireEvent.click((await screen.findByText("Sent the draft over")).closest("button")!);
    expect(hub).toHaveBeenCalledTimes(1);
  });
  it("an unresolved thing goes to its own line in Needs You when that line is on the page", async () => {
    draw();
    fireEvent.click(await head());
    fireEvent.click((await screen.findByText("Which venue?", { selector: "[data-digest-issue] span" })).closest("button")!);
    await waitFor(() => expect(document.querySelector(".chat-row-found")?.getAttribute("data-about")).toBe(`question:${Q}`));
    expect(hub).not.toHaveBeenCalled();
    expect(owedThing()).toBeNull();
  });
  it("and to its own card on Assistants when it waits there: a request, or a line the page does not draw", async () => {
    draw();
    fireEvent.click(await head());
    fireEvent.click((await screen.findByText("Add a task")).closest("button")!);
    expect(hub).toHaveBeenCalledTimes(1);
    expect(owedThing()).toMatchObject({ kind: "request", id: R });
    clearOwedThing();
    fireEvent.click(screen.getByText("Dot Stopped Making Progress").closest("button")!);
    expect(hub).toHaveBeenCalledTimes(2);
    expect(owedThing()).toBeNull();
  });
  it("K1: a day nothing ran is one line that says so; a tap acknowledges it and unfolds nothing", async () => {
    h.answer = full({ count: 0, more: 0, changes: [], issues: [] });
    draw();
    const line = await head();
    expect(line.textContent).toContain("Nothing Ran Since the Last Report");
    expect(line.hasAttribute("aria-expanded")).toBe(false);
    fireEvent.click(line);
    await waitFor(() => expect(acks()).toBe(1));
    expect(document.querySelectorAll("[data-digest-issue]").length).toBe(0);
  });
  it("K4: paused says so on the line, in the warn colour, and opening it takes the words away", async () => {
    h.answer = { ...full({ paused: true }), paused: true };
    draw();
    const line = await head();
    expect(line.querySelector(".fact.warn")?.textContent).toBe("New Work Is Paused Until You Open This");
    fireEvent.click(line);
    await waitFor(() => expect(document.querySelector(".fact.warn")).toBeNull());
  });
  it("an acknowledgment the server did not take is asked again at the next tap", async () => {
    h.ackOk = false;
    draw();
    fireEvent.click(await head());
    await waitFor(() => expect(acks()).toBe(1));
    h.ackOk = true;
    fireEvent.click(await head()); fireEvent.click(await head());
    await waitFor(() => expect(acks()).toBe(2));
  });
  it("yesterday's, once opened, is over and is not drawn; unopened it still is", async () => {
    const y = new Date(now); y.setDate(now.getDate() - 1);
    h.answer = full({ day: iso(y), acknowledged_at: now.toISOString() });
    const first = draw();
    await waitFor(() => expect(h.calls.some((c) => c.fn === "digest_today")).toBe(true));
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText("Your Morning Report")).toBeNull();
    first.unmount();
    h.answer = full({ day: iso(y) });
    draw();
    expect((await head()).textContent).toContain("Yesterday");
  });
});

describe("the two other ways in", () => {
  it("the line in the list that says it is waiting opens it here, which acknowledges it", async () => {
    draw();
    await head();
    let did = false;
    act(() => { did = openReport(); });
    expect(did).toBe(true);
    await waitFor(() => expect(acks()).toBe(1));
    expect((await head()).getAttribute("aria-expanded")).toBe("true");
  });
  it("a tapped alert for the report opens it here too, and the tap is taken", async () => {
    oweThing({ kind: "digest", id: D });
    draw();
    await waitFor(() => expect(acks()).toBe(1));
    expect(owedThing()).toBeNull();
    expect((await head()).getAttribute("aria-expanded")).toBe("true");
  });
  it("with no report on the page the list is told so, and keeps its own sheet", async () => {
    h.answer = { ok: true, paused: false, rule: { on: true, at: "07:00", tz: null, live: true, push: true }, report: null };
    draw();
    await screen.findByText("Morning Report");
    expect(openReport()).toBe(false);
  });
});

describe("its time and its switch, on the page's own controls", () => {
  it("one line that says On and the time; the sheet turns it off and on and takes a time", async () => {
    draw();
    const line = (await screen.findByText("Morning Report")).closest("button")!;
    expect(line.textContent).toContain("On");
    expect(line.textContent).toContain("7:00 AM");
    fireEvent.click(line);
    const time = await screen.findByLabelText("Morning Report Time") as HTMLInputElement;
    expect(time.value).toBe("07:00");
    fireEvent.change(time, { target: { value: "09:30" } });
    await waitFor(() => expect(h.calls.find((c) => c.fn === "digest_set")?.args).toMatchObject({ p_on: true, p_at: "09:30" }));
    await waitFor(() => expect(line.textContent).toContain("9:30 AM"));
    fireEvent.click(screen.getByText("Send a Morning Report"));
    await waitFor(() => expect(line.textContent).toContain("Off"));
    expect(screen.queryByLabelText("Morning Report Time")).toBeNull();
    // The sheet closes by its own button.
    fireEvent.click(screen.getByText("Done"));
    expect(screen.queryByText("Send a Morning Report")).toBeNull();
  });
  it("no control is drawn where the server's clock for reports is not running", async () => {
    h.answer = full({}, { live: false });
    draw();
    await head();
    expect(screen.queryByText("Morning Report")).toBeNull();
  });
});

describe("a server with no 0114", () => {
  it("draws no report and no control", async () => {
    h.missing = true;
    const { container } = draw();
    await waitFor(() => expect(h.calls.some((c) => c.fn === "digest_today")).toBe(true));
    await act(async () => { await Promise.resolve(); });
    expect(container.querySelector("[data-digest]")).toBeNull();
    expect(screen.queryByText("Morning Report")).toBeNull();
    expect(screen.queryByText("Your Morning Report")).toBeNull();
  });
});
