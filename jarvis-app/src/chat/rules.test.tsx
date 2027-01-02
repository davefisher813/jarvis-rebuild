// @vitest-environment jsdom
// 10/10 ITEM 16 (Astra): "Give conflicting personal and foundation rules. Override one for one client. Start a fresh thread. Retrieve the
// right rule, revoke it and verify it drops out of downstream context and search."
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useChat, usePeople, useTasks, useCategories, useDecisions, useRules } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { readRule, readRevoke, readWhy, placeAsk, ruleAnswer, whyAnswer, lastRuleIn } from "./rules";
import { runSearch } from "../search/search";
import { useAIContext } from "../ai/useAIContext";
import { powerKey } from "./power";
import { writeMirror } from "../data/SettingsService";
import { addDays, todayISO } from "../schedule/calendar";
import { shortDate } from "../shared/dateFormat";
import type { AIService } from "../ai/AIService";
import type { DecisionRecord } from "../decisions/types";
import type { ChatMessage } from "./ChatService";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
const ai = vi.hoisted(() => ({ available: false, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
const toast = vi.hoisted(() => ({ show: vi.fn() }));
vi.mock("../shared/toast", () => ({ showToast: (o: unknown) => toast.show(o) }));

const TODAY = todayISO();
let tasks: ReturnType<typeof useTasks> | null = null, people: ReturnType<typeof usePeople> | null = null, chat: ReturnType<typeof useChat> | null = null;
let cats: ReturnType<typeof useCategories> | null = null, decisions: ReturnType<typeof useDecisions> | null = null, rules: ReturnType<typeof useRules> | null = null;
let gather: ReturnType<typeof useAIContext> | null = null;
function Grab() { tasks = useTasks(); people = usePeople(); chat = useChat(); cats = useCategories(); decisions = useDecisions(); rules = useRules(); gather = useAIContext(); return null; }
const goTo = vi.fn();
let n = 0, user = "", store: Store | null = null;
/** Open the chat. With `thread`, a separate chat on the same account and records: a fresh thread that has seen none of the earlier talk. */
const open = async (thread?: string) => {
  if (!thread) { user = "rules-" + ++n; store = new Store(new InMemoryAdapter()); writeMirror(powerKey(user), { value: { eventAdd: "free", eventMove: "free" }, updatedAt: 0 }); }
  chat = null;
  render(<NotesProvider userId={user} store={store!}><Grab /><ChatFlow onOpen={goTo} {...(thread ? { thread } : {})} /></NotesProvider>);
  await waitFor(() => expect(chat).not.toBeNull());
};
const type = async (text: string) => {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
const settle = (ms = 300) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const said = () => [...document.querySelectorAll(".chat-row.jarvis, .msg.jarvis, [data-role=jarvis]")].map((e) => e.textContent ?? "");
const lastCard = () => [...document.querySelectorAll(".answer-card")].at(-1) as HTMLElement;

// The pass test's records: a personal rule, a foundation rule that disagrees, and one client's own.
let ids = { personal: "", foundation: "", kim: "", p: "", f: "", k: "" };
const seed = async () => {
  ids.personal = (await cats!.create("Personal", "blue" as never))!;
  ids.foundation = (await cats!.create("Foundation", "green" as never))!;
  ids.kim = (await people!.create({ name: "Kim Lee", group: "contacts", categoryIds: [ids.foundation] } as never))!;
  ids.p = (await decisions!.create({ decision: "Keep paper receipts for seven years", why: "the accountant asked", links: [{ type: "org", id: ids.personal, label: "Personal" }] }))!;
  ids.f = (await decisions!.create({ decision: "Scan receipts and shred the paper", links: [{ type: "org", id: ids.foundation, label: "Foundation" }], source: { kind: "chat", at: new Date().toISOString() } }))!;
  ids.k = (await decisions!.create({ decision: "Mail the original receipts back", links: [{ type: "person", id: ids.kim, label: "Kim Lee" }] }))!;
};

beforeEach(() => { cleanup(); tasks = null; chat = null; ai.available = false; ai.complete.mockReset(); ai.completeTurn.mockReset(); toast.show.mockReset(); goTo.mockReset(); localStorage.clear(); });

describe("the lines are read in code", () => {
  it("what he decided, however he asks", () => {
    expect(readRule("What's my rule on receipts for Kim Lee?")).toBe("receipts for Kim Lee");
    expect(readRule("what did I decide about refunds")).toBe("refunds");
    expect(readRule("What is the policy for late fees in the foundation?")).toBe("late fees in the foundation");
    expect(readRule("did we decide anything about mileage")).toBe("mileage");
    for (const l of ["what's my schedule", "rule out Tuesday", "I decided to move to Friday", "what did I decide", "decide about the roof"]) expect(readRule(l)).toBeNull();
  });
  it("a revoke, and it is never taken for a plain never mind", () => {
    expect(readRevoke("revoke that rule")).toEqual({ topic: null, sure: true });
    expect(readRevoke("That decision no longer applies.")).toEqual({ topic: null, sure: true });
    expect(readRevoke("forget that decision")).toEqual({ topic: null, sure: true });
    expect(readRevoke("revoke my rule on receipts for Kim Lee")).toEqual({ topic: "receipts for Kim Lee", sure: true });
    for (const l of ["forget that", "never mind", "cancel that", "drop the kids at 5", "revoke"]) expect(readRevoke(l)).toBeNull();
  });
  it("why did you do that", () => {
    for (const l of ["Why did you do that?", "why'd you file it there", "why did you move that", "Why that?"]) expect(readWhy(l)).toBe(true);
    for (const l of ["why is the sky blue", "why did Kim cancel", "why"]) expect(readWhy(l)).toBe(false);
  });
});

describe("where a question is about", () => {
  const people = [{ id: "k1", data: { name: "Kim Lee", categoryIds: ["a-f"] } }, { id: "k2", data: { name: "Kim Park" } }, { id: "d", data: { name: "Dana Park", aliases: ["Dee"] } }];
  const areas = [{ id: "a-f", data: { name: "Foundation" } }, { id: "a-p", data: { name: "Personal" } }, { id: "a-e", data: { name: "Elite Squad" } }];
  it("a whole name is one person, with the areas they are in", () => {
    expect(placeAsk("receipts for Kim Lee", { people, areas })).toEqual({ topic: "receipts", where: { personId: "k1", areas: ["a-f"] }, placed: "Kim Lee" });
    expect(placeAsk("receipts for Dee", { people, areas }).where).toEqual({ personId: "d", areas: [] });
  });
  it("a name two people fit picks neither", () => {
    const a = placeAsk("receipts for Kim", { people, areas });
    expect(a.where).toBeNull();
    expect(a.unsure).toEqual({ said: "Kim", names: ["Kim Lee", "Kim Park"] });
    expect(ruleAnswer("receipts for Kim", { decisions: [], people, areas }, "2026-03-11").text).toBe("2 Fit “Kim” · Kim Lee, Kim Park · Say Which");
  });
  it("an area by its name, with or without the", () => {
    expect(placeAsk("receipts in the foundation", { people, areas }).where).toEqual({ area: "a-f" });
    expect(placeAsk("receipts for elite squad", { people, areas }).placed).toBe("Elite Squad");
  });
  it("a tail that names nobody is part of what it is about", () => {
    expect(placeAsk("paying for parking", { people, areas })).toEqual({ topic: "paying for parking", where: null, placed: null });
  });
});

describe("why did you do that, from the thread", () => {
  const msg = (id: string, role: "user" | "jarvis", text: string, extra: object = {}): ChatMessage => ({ id, data: { role, text, ts: "2026-03-11T15:14:00", ...extra } });
  it("the words it was done on, the record it made, and a rule his words match", () => {
    const thread = [msg("1", "user", "practice at 5 tomorrow"), msg("2", "jarvis", "Added · Practice", { provenance: { kind: "action", refs: [{ kind: "event", id: "e1", label: "Practice" }] } }), msg("3", "jarvis", "Anything else?", { provenance: { kind: "records" } })];
    const rule = (evidence: string[]) => [{ id: "r1", data: { kind: "alias" as const, scope: "capture.category", from: "practice", to: "a-e", evidence, createdAt: "2026-03-01T10:00:00Z" } }];
    const a = whyAnswer(thread, rule(["one tap"]), () => "Elite Squad");
    expect(a.text).toMatch(/^You Said “practice at 5 tomorrow” · At 3:14 PM · Your Rule: “practice” Means Elite Squad$/);
    expect(a.refs).toEqual([{ kind: "event", id: "e1", label: "Practice" }]);
    // A rule the app worked out from two corrections is said as worked out, never as his decision.
    expect(whyAnswer(thread, rule(["first", "second"]), () => "Elite Squad").text).toContain("Worked Out from Your Corrections: “practice” Means Elite Squad");
    // A rule made after the thing was done had no part in it.
    expect(whyAnswer(thread, [{ id: "r2", data: { ...rule(["x"])[0]!.data, createdAt: "2026-03-12T10:00:00Z" } }], () => "Elite Squad").text).not.toContain("Means");
    // A name he put right is said as he put it right, never as an area it goes to.
    expect(whyAnswer(thread, [{ id: "r3", data: { ...rule(["one"])[0]!.data, scope: "name.spelling", from: "Practice", to: "Praktice" } }], () => null).text).toContain("Your Rule: Praktice, Not Practice");
  });
  it("a card he approved says so, and nothing done says nothing was", () => {
    const thread = [msg("1", "user", "add milk to my list"), msg("2", "jarvis", "Saved", { provenance: { kind: "action", operation: { id: "o", tool: "create_task", state: "saved" } } })];
    expect(whyAnswer(thread, [], () => null).text).toBe("You Said “add milk to my list” · At 3:14 PM · You Approved the Card");
    expect(whyAnswer([msg("1", "user", "hi")], [], () => null)).toEqual({ text: "Nothing Done in This Chat Yet" });
  });
  it("the last answered decision in a thread is the newest Your Decision card's first row", () => {
    const card = (id: string) => ({ provenance: { kind: "records", card: { title: "Your Decision", door: { kind: "place", id: "decisions", label: "Open Decisions" }, rows: [{ kind: "decision", id, label: "x" }, { kind: "decision", id: "other", label: "y" }] } } });
    expect(lastRuleIn([msg("1", "jarvis", "a", card("d1")), msg("2", "user", "q"), msg("3", "jarvis", "b", card("d2")), msg("4", "jarvis", "c", { provenance: { kind: "records", card: { title: "Your Decisions", door: { kind: "place", id: "decisions", label: "x" }, rows: [{ kind: "decision", id: "d3", label: "z" }] } } })])).toBe("d2");
    expect(lastRuleIn([msg("1", "user", "q")])).toBeNull();
  });
});

describe("Astra's pass test, in the real chat", () => {
  it("a fresh thread retrieves the right rule for the client, the area and nobody", async () => {
    await open();
    await seed();
    cleanup();
    await open("fresh-1");

    await type("What's my rule on receipts for Kim Lee?");
    const since = `Since ${shortDate(TODAY)}`;
    expect(await screen.findByText(`Mail the Original Receipts Back · For Kim Lee · ${since} · 1 Wider Decision Set Aside`)).toBeInTheDocument();
    let rows = [...lastCard().querySelectorAll(".answer-row")].map((r) => r.textContent);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Mail the original receipts back");
    expect(rows[1]).toContain("Scan receipts and shred the paper");
    expect(rows[1]).toContain("Set Aside Here");
    // The personal rule is about receipts too, and has no say over a foundation client.
    expect(lastCard().textContent).not.toContain("Keep paper receipts");
    // One tap opens the decision itself.
    fireEvent.click(lastCard().querySelectorAll(".answer-row")[0]!);
    expect(goTo).toHaveBeenCalledWith("decision", ids.k);

    await type("what's my rule on receipts for the foundation");
    expect(await screen.findByText(`Scan Receipts and Shred the Paper · For Foundation · ${since} · From Chat`)).toBeInTheDocument();
    await type("what did I decide about receipts for personal?");
    expect(await screen.findByText(`Keep Paper Receipts for Seven Years · For Personal · ${since} · Because the accountant asked`)).toBeInTheDocument();

    // No place named: three decisions that apply in different places. All shown, none chosen.
    await type("What's my rule on receipts?");
    expect(await screen.findByText("3 Decisions About Receipts · They Apply in Different Places")).toBeInTheDocument();
    rows = [...lastCard().querySelectorAll(".answer-row")].map((r) => r.textContent);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain("For Kim Lee");
    // Nothing went to the AI and nothing was written.
    expect(ai.complete).not.toHaveBeenCalled();
    expect((await tasks!.listTasks()).length).toBe(0);
  });

  it("revoke is a card first; revoked, it is out of the answer, the search and the AI's context; Undo puts it back", async () => {
    await open();
    await seed();
    cleanup();
    await open("fresh-2");
    const inContext = async () => (await gather!()).decisions ?? [];
    expect((await inContext()).some((l) => l.includes("Mail the original receipts back") && l.includes("applies only to Kim Lee"))).toBe(true);

    await type("What's my rule on receipts for Kim Lee?");
    await screen.findByText(/^Mail the Original Receipts Back · For Kim Lee/);
    await type("Revoke that rule");
    const c = (await screen.findByText("Revoke This Decision?")).closest("[role=group]") as HTMLElement;
    expect(within(c).getByText("Mail the original receipts back · For Kim Lee")).toBeInTheDocument();
    // Until he taps, nothing has changed.
    expect((await decisions!.get(ids.k))!.data.revokedAt).toBeUndefined();
    fireEvent.click(within(c).getByRole("button", { name: "Revoke" }));
    expect(await screen.findByText("Revoked · Mail the Original Receipts Back")).toBeInTheDocument();
    const gone = (await decisions!.get(ids.k))!;
    expect(gone.data.revokedAt).toBeTruthy();
    // Kept whole: the words and where it applied are still on the record.
    expect(gone.data.decision).toBe("Mail the original receipts back");

    // The same question now gets the foundation's rule, with nothing set aside.
    await type("What's my rule on receipts for Kim Lee?");
    expect(await screen.findByText(`Scan Receipts and Shred the Paper · For Foundation · Since ${shortDate(TODAY)} · From Chat`)).toBeInTheDocument();
    expect(lastCard().textContent).not.toContain("Mail the original");
    // Search: the list every reader takes no longer holds it.
    const live = await decisions!.list();
    expect(live.map((d) => d.id)).not.toContain(ids.k);
    const found = runSearch("original receipts", { tasks: [], events: [], notes: [], people: [], projects: [], accounts: [], goals: [], categories: [], decisions: live, strands: [] });
    expect(found.decisions).toEqual([]);
    expect(runSearch("receipts", { tasks: [], events: [], notes: [], people: [], projects: [], accounts: [], goals: [], categories: [], decisions: live, strands: [] }).decisions.map((d) => d.id).sort()).toEqual([ids.f, ids.p].sort());
    // The AI's context: gone, and the two left carry where they apply.
    const ctx = await inContext();
    expect(ctx.join(" | ")).not.toContain("Mail the original");
    expect(ctx.some((l) => l.startsWith("Scan receipts and shred the paper (applies only to Foundation"))).toBe(true);
    expect((await decisions!.listRevoked()).map((d) => d.id)).toEqual([ids.k]);

    // Undo: back in force exactly as it was, and said in the thread.
    fireEvent.click(screen.getAllByRole("button", { name: "Undo" }).at(-1)!);
    await screen.findByText("Back in Force · Mail the Original Receipts Back");
    expect((await decisions!.get(ids.k))!.data.revokedAt).toBeUndefined();
    await type("What's my rule on receipts for Kim Lee?");
    await waitFor(() => expect(screen.getAllByText(/^Mail the Original Receipts Back · For Kim Lee/).length).toBe(2));
  });

  it("Not Now on the card revokes nothing, and a revoke with nothing asked first asks which", async () => {
    await open();
    await seed();
    await type("revoke that decision");
    expect(await screen.findByText("Which decision? · Ask What You Decided First")).toBeInTheDocument();
    await type("revoke my rule on receipts for Kim Lee");
    const c = (await screen.findByText("Revoke This Decision?")).closest("[role=group]") as HTMLElement;
    fireEvent.click(within(c).getByRole("button", { name: "Not Now" }));
    await settle();
    expect((await decisions!.listRevoked())).toEqual([]);
    // A topic with decisions in different places and no place named is never revoked on a guess.
    await type("revoke my rule on receipts");
    expect(await screen.findByText("3 Decisions About Receipts · They Apply in Different Places")).toBeInTheDocument();
    expect(screen.queryByText("Revoke This Decision?")).toBeNull();
  });

  it("nothing in force says so, names what was revoked or has not started, and never says never decided", async () => {
    await open();
    await seed();
    await decisions!.revoke(ids.p);
    const soon = addDays(TODAY, 9);
    await decisions!.create({ decision: "Receipts go to the bookkeeper", links: [{ type: "org", id: ids.personal, label: "Personal" }], effectiveOn: soon });
    await type("what's my rule on receipts for personal");
    expect(await screen.findByText("Nothing in Force About Receipts for Personal · 1 Not Started Yet · 1 Revoked")).toBeInTheDocument();
    const rows = [...lastCard().querySelectorAll(".answer-row")].map((r) => r.textContent);
    expect(rows[0]).toContain(`Starts ${shortDate(soon)}`);
    expect(rows[1]).toContain(`Revoked ${shortDate(TODAY)}`);
    await type("what did I decide about parking");
    // Nothing was ever saved about it, and where that was looked for is said ("the thing found, or a plain 'I can't find it', never a guess").
    expect(await screen.findByText(/^No Decision Saved About Parking/)).toHaveTextContent("Checked Your Decisions, Notes and What You’ve Told Me");
  });

  it("why did you do that: his own words, the time, and the record as the link", async () => {
    await open();
    // A line the app is sure of is done at once, with the AI off.
    await type("Dinner with Marco Thursday 7pm");
    await waitFor(async () => expect((await chat!.list()).some((m) => m.data.role === "jarvis" && m.data.provenance?.kind === "action")).toBe(true));
    await settle();
    const made = (await chat!.list()).find((m) => m.data.provenance?.kind === "action")!;
    await type("Why did you do that?");
    const line = await screen.findByText(/^You Said “Dinner with Marco Thursday 7pm” · At \d{1,2}:\d{2} [AP]M · Your Own Words, So It Was Done at Once$/);
    // The record it made is the link under the answer: the same one the receipt carried.
    const why = (await chat!.list()).at(-1)!;
    expect(why.data.provenance?.refs?.map((r) => r.id)).toEqual(made.data.provenance!.refs!.map((r) => r.id));
    expect(why.data.provenance!.refs!.length).toBeGreaterThan(0);
    const link = [...line.closest(".chat-row")!.querySelectorAll("button")].find((x) => /^Open /.test(x.textContent ?? ""))!;
    fireEvent.click(link);
    // An event is read in its sheet first (detail B): one tap from the answer to the record.
    expect(within(await screen.findByRole("dialog")).getAllByText(/Dinner with Marco/i).length).toBeGreaterThan(0);
    expect(ai.complete).not.toHaveBeenCalled();
  });
});
