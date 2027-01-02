// @vitest-environment jsdom
// DESIGN PICKS (Build Two). What the Room settled on 22 December 2026, held in place: nothing picked for him, nothing signed by silence,
// the exact words shown before they are recorded, a change replaces rather than edits, and no page outside this one wears an option.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import DesignPicksPage, { PICK_WORDS } from "./DesignPicksPage";
import { PICKS, lookWith, orderFor, orderWords, signedKey, sourceRef } from "./catalog";
import { CoreLine, CorePage, CoreSection, LOOK_NOW } from "../core/CorePage";
import { NOT_MOVED } from "../core/exceptions";
import { NotesProvider } from "../data/NotesProvider";
import type { Ruling } from "../hub/hubClient";

const ruling = (over: Partial<Ruling> = {}): Ruling => ({ id: "r1", scope: "design.d3", title: "The Page Head", words: "A, Large Name", source_kind: "direct",
  source_ref: "design-picks:d3:C@abc on schedule", relayed_by: null, ruled_at: new Date().toISOString(), status: "active", ...over });
const fake = (rulings: Ruling[] = [], publish: unknown = { ruling_id: "new", supersedes_id: null }) => {
  const calls: [string, Record<string, unknown>][] = [];
  const client = { rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
    calls.push([fn, args]);
    return { data: fn === "continuity_overview" ? { items: [], holds: [], rulings } : publish, error: null };
  }) };
  return { client: client as never, calls };
};
const show = (client: never) => render(<NotesProvider userId="u1"><DesignPicksPage onBack={() => {}} client={client} /></NotesProvider>);
const openCard = async (name: string) => { fireEvent.click(await screen.findByRole("button", { name: new RegExp(name) })); };
beforeEach(() => localStorage.clear());

describe("design picks", () => {
  it("opens with nothing picked and nothing to sign", async () => {
    const f = fake(); show(f.client);
    await screen.findAllByText(PICK_WORDS.yours);
    await openCard("The Page Head");
    for (const k of ["A", "B", "C"]) expect(screen.getByRole("button", { name: new RegExp(`^${k}, `) })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: PICK_WORDS.sign })).toBeDisabled();
    expect(f.calls.some(([fn]) => fn === "ruling_publish")).toBe(false);
  });

  it("shows the exact words, then records those words and nothing else", async () => {
    const f = fake(); show(f.client);
    await screen.findAllByText(PICK_WORDS.yours);
    await openCard("The Line");
    fireEvent.click(screen.getByRole("button", { name: /^B, / }));
    fireEvent.change(screen.getByLabelText(PICK_WORDS.own), { target: { value: "But smaller icons" } });
    fireEvent.click(screen.getByRole("button", { name: PICK_WORDS.sign }));
    expect(f.calls.some(([fn]) => fn === "ruling_publish")).toBe(false);
    const said = document.querySelector(".form-sheet .pk-words")!.textContent!;
    expect(said.startsWith("But smaller icons\nB, Line With a Small Icon")).toBe(true);
    fireEvent.click(within(document.querySelector(".form-sheet") as HTMLElement).getByText("Sign"));
    await waitFor(() => expect(f.calls.some(([fn]) => fn === "ruling_publish")).toBe(true));
    const sent = f.calls.find(([fn]) => fn === "ruling_publish")![1].p_ruling as Record<string, string>;
    expect(sent.words).toBe(said);
    expect(sent.scope).toBe("design.d5");
    expect(sent).not.toHaveProperty("source_kind");
    expect(sent.source_ref).toMatch(/^design-picks:d5:B@/);
  });

  it("his own words alone can be signed", async () => {
    show(fake().client);
    await screen.findAllByText(PICK_WORDS.yours);
    await openCard("The Section Head");
    fireEvent.change(screen.getByLabelText(PICK_WORDS.own), { target: { value: "Between the two" } });
    expect(screen.getByRole("button", { name: PICK_WORDS.sign })).toBeEnabled();
    expect(orderWords(PICKS[1]!, null, " Between the two ")).toBe("Between the two");
  });

  it("a change names the order it replaces", async () => {
    const f = fake([ruling()]); show(f.client);
    await screen.findByText(/^Signed /);
    await openCard("The Page Head");
    fireEvent.click(screen.getByRole("button", { name: /^A, / }));
    fireEvent.click(screen.getByRole("button", { name: PICK_WORDS.change }));
    expect(screen.getByText("It Replaces")).toBeInTheDocument();
    fireEvent.click(within(document.querySelector(".form-sheet") as HTMLElement).getByText("Sign"));
    await waitFor(() => expect(f.calls.find(([fn]) => fn === "ruling_publish")?.[1].p_ruling).toMatchObject({ supersedes_id: "r1" }));
  });

  it("a refused save says so and keeps his words", async () => {
    show(fake([], { error: "VERSION_CONFLICT" }).client);
    await screen.findAllByText(PICK_WORDS.yours);
    await openCard("The Page Head");
    fireEvent.change(screen.getByLabelText(PICK_WORDS.own), { target: { value: "Mine" } });
    fireEvent.click(screen.getByRole("button", { name: PICK_WORDS.sign }));
    fireEvent.click(within(document.querySelector(".form-sheet") as HTMLElement).getByText("Sign"));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(within(document.querySelector(".form-sheet") as HTMLElement).getByText("Try Again")).toBeInTheDocument();
    // A draft belongs to the account that typed it (10/10 item 29), so its key carries the account.
    expect(JSON.parse(localStorage.getItem("jarvis.designPick.d3.v1::u1")!)).toEqual({ key: null, typed: "Mine" });
  });

  it("comes back to where he left off, and says it is not signed", async () => {
    const first = fake(); const one = show(first.client);
    await screen.findAllByText(PICK_WORDS.yours);
    await openCard("The Line");
    fireEvent.click(screen.getByRole("button", { name: /^C, / }));
    one.unmount();
    const f = fake(); show(f.client);
    expect(await screen.findByText("Started, Not Signed")).toBeInTheDocument();
    await openCard("The Line");
    expect(screen.getByRole("button", { name: /^C, / })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(PICK_WORDS.notYet)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^C, / }));
    expect(screen.getByRole("button", { name: PICK_WORDS.sign })).toBeDisabled();
    expect([...first.calls, ...f.calls].some(([fn]) => fn === "ruling_publish")).toBe(false);
  });

  it("the line can be seen on a list of different kinds", async () => {
    show(fake().client);
    await screen.findAllByText(PICK_WORDS.yours);
    await openCard("The Line");
    fireEvent.click(screen.getByRole("button", { name: "See It on a Mixed List" }));
    fireEvent.click(screen.getByRole("button", { name: /^B, / }));
    expect(document.querySelectorAll(".pk-page .core-line-glyph")).toHaveLength(5);
  });

  it("Pages Moved Over names Full Day on its own line, and every line there has its icon", async () => {
    show(fake().client);
    await screen.findAllByText(PICK_WORDS.yours);
    // Four since 29 December 2026: the pages a visitor sees and the admin page wear the picks now, so they left the list.
    const names = ["Full Day", "Writing Screens", "Screens in Use", "Loading and Error Screens"];
    for (const n of names) expect(screen.getByText(n, { selector: ".core-line-title" }).closest(".core-line")!.querySelector(".core-line-glyph svg"), n).not.toBeNull();
    // Dave's ruling, by Alfred the same evening: Full Day is an exception by that name, so it stands with the pages that are not held to the picks.
    expect(NOT_MOVED.map((n) => n.name)).toEqual(names);
    expect(screen.queryByText("Now on Your Signed Picks")).toBeNull();
  });

  it("every option has its frozen picture", () => {
    const img = readdirSync(join(process.cwd(), "../docs/catalog/picks/d3-d5/img"));
    for (const p of PICKS) for (const o of p.options) expect(img).toContain(`${p.id}-${o.key.toLowerCase()}-schedule-dark.jpg`);
  });

  it("signing is off while what he already signed cannot be read", async () => {
    render(<NotesProvider userId="u1"><DesignPicksPage onBack={() => {}} client={null} /></NotesProvider>);
    await screen.findAllByText(PICK_WORDS.unread);
    await openCard("The Page Head");
    fireEvent.click(screen.getByRole("button", { name: /^A, / }));
    expect(screen.getByRole("button", { name: PICK_WORDS.sign })).toBeDisabled();
  });

  it("only his own direct ruling is an order", () => {
    const d3 = PICKS[0]!;
    expect(orderFor(d3, [ruling({ source_kind: "relayed" }), ruling({ source_kind: "recommendation" }), ruling({ status: "superseded" })])).toBeNull();
    expect(signedKey(d3, [ruling()])).toBe("C");
    expect(signedKey(d3, [ruling({ source_ref: sourceRef(d3, null, "schedule", "x") })])).toBeNull();
    // A later card is drawn on what he already signed; this card on the option he is looking at.
    expect(lookWith(PICKS[2]!, "B", [ruling()])).toEqual({ head: "C", sect: "A", line: "B" });
  });

  it("every option has one tradeoff and every card one reason", () => {
    for (const p of PICKS) {
      expect(p.why.length).toBeGreaterThan(0);
      expect(p.options.map((o) => o.key)).toContain(p.ours);
      for (const o of p.options) expect(o.tradeoff.length).toBeGreaterThan(0);
    }
  });

  it("every page wears what he signed on 22 December 2026 (A, A, B), and only Design Picks may draw another option", () => {
    const { container } = render(<CorePage title="Life" kicker="K" lead="L"><CoreSection title="S"><CoreLine title="T" mark={{ hue: "red", glyph: <i /> }} onOpen={() => {}} /></CoreSection></CorePage>);
    expect(LOOK_NOW).toEqual({ head: "A", sect: "A", line: "B" });
    expect(container.querySelector(".core-line-glyph")).toBeTruthy();
    expect(container.querySelector(".core-hero")).toBeTruthy();
    expect(container.querySelector(".row-ico, .chev, .core-lines-card, .core-sect-caps, .pagehead, .core-namebar")).toBeNull();
    expect(files().filter((f) => /CoreLookContext\.Provider/.test(read(f))).map((f) => f.replace(SRC + "/", ""))).toEqual(["picks/DesignPicksPage.tsx"]);
  });

  it("says about how many screens use each part, counted from the code", () => {
    const real = { d3: /<CorePage|<PageHeader|<LargeTitleNav|<PageHero/, d4: /className="sh2|<CoreSection|<SectionHead/, d5: /<CoreLine|<Row\b/ } as Record<string, RegExp>;
    for (const p of PICKS) {
      const n = files().filter((f) => real[p.id]!.test(read(f))).length;
      expect(Math.abs(n - p.usedOn) / n, `${p.id}: the card says ${p.usedOn}, the code says ${n}`).toBeLessThan(0.1);
    }
  });
});

const SRC = join(process.cwd(), "src");
const cache = new Map<string, string>();
const read = (f: string) => { if (!cache.has(f)) cache.set(f, readFileSync(f, "utf8")); return cache.get(f)!; };
let all: string[] | null = null;
function files(): string[] {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === "bench" ? [] : walk(p)) : /\.tsx$/.test(n) && !/\.test\./.test(n) ? [p] : []; });
  return (all ??= walk(SRC));
}
