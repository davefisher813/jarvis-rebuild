// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Capacitor } from "@capacitor/core";
import type { BrainMemoryService } from "../ai/brainMemoryService";
import { NotesProvider, useBrainMemory, useCategories } from "../data/NotesProvider";
import { AuthProvider } from "../auth/AuthProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { GoogleSessionProvider } from "../connections/google/GoogleSession";
import SettingsPage from "../more/SettingsPage";
import AccountPage from "./AccountPage";
import AppearancePage from "./AppearancePage";
import BookingPage from "./BookingPage";
import BrainSettingsPage from "./BrainSettingsPage";
import AIControlPage from "./AIControlPage";
import WhatItRemembersPage from "./WhatItRemembersPage";
import NotificationsPage, { emailFoot, webNote } from "./NotificationsPage";
import { Head, DangerRow } from "./kit";
import ConnectionsPage from "../connections/ConnectionsPage";
import CategoriesPage from "../categories/screens/CategoriesPage";
import CategorySheet from "../categories/screens/CategorySheet";
import { filledSettingsIcon, FILLED_FALLBACK } from "../shared/filledIcons";
import * as toast from "../shared/toast";
import * as webPush from "../shared/webPush";

// THE SETTINGS SWEEP, ROUND 1B (Dave 2026-10-05: "Everything should look PERFECT. I want the most aesthetically pleasing app ever. He opens the
// app and finds nothing."). Each test below fails without the change it names; the stylesheet ones read the CSS text, since jsdom draws none.

const CSS = ["jarvis-design-system.css", "components.css", "ruled.css", "editor.css"]
  .map((f) => readFileSync(join(process.cwd(), "src/styles", f), "utf8")).join("\n");
/** The body of the last rule whose selector list contains `sel` (later rules win, so the last is the live one). */
function rule(sel: string): string {
  const bare = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  let found = "";
  for (const m of bare.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (m[1]!.split(",").some((s) => s.trim() === sel)) found = m[2]!;
  }
  return found;
}
const norm = (e: Element | null) => (e?.textContent ?? "").replace(/\s+/g, " ").trim();

describe("Settings hub: every row wears its own type's colour, one glyph style, no placeholder disc", () => {
  const view = () => render(<AuthProvider><NotesProvider userId="u-sweep-hub"><SettingsPage onNavigate={() => {}} /></NotesProvider></AuthProvider>);
  const tone = (el: Element) => [...el.classList].find((c) => c.startsWith("cat-fg-") || c === "lib-ico-brand");

  // SUPERSEDED (the remodel's finish, Dave's walk Dec 19: "Settings is the old list"): no tile and no colour per row. What is kept
  // is that no row borrows a type's colour or the red: a settings line wears the one ink and the one grey.
  it("each line has its kind’s small icon (D5 B, signed 22 December 2026), and no words wear a colour: the one ink, the facts the one grey", () => {
    const { container } = view();
    const rows = [...container.querySelectorAll(".core-line")];
    expect(rows.length).toBe(5); // the closed five (Dave's W18 ruling, adopted 26 December 2026); it was 14 under Settings B
    for (const r of rows) {
      expect(r.querySelectorAll(".core-line-glyph").length, norm(r.querySelector(".core-line-title"))).toBe(1);
      expect(r.querySelector(".core-line-title[class*='cat-fg-'], .core-line-title [class*='cat-fg-'], .core-line-facts [class*='cat-fg-'], .lib-ico-brand"), norm(r.querySelector(".core-line-title"))).toBeNull();
    }
  });

  it("Booking has its own calendar glyph and no destination falls back to the placeholder disc", () => {
    expect(filledSettingsIcon("booking")).not.toBe(FILLED_FALLBACK);
    const { container } = view();
    for (const route of ["account", "notifsettings", "appearance", "feedbackstyle", "categories", "training", "booking", "edittabs", "connections", "emailsections", "aicontrol", "learned", "brainsettings", "backup", "advanced", "about"]) {
      expect(filledSettingsIcon(route), route + " has a drawn glyph").not.toBe(FILLED_FALLBACK);
    }
  });

  // AMENDED 26 December 2026 (Dave's W18 ruling, adopted that day): a closed list of five has no groups, so it is one run of lines with no head.
  // It was twelve things in four groups by his 24 December order.
  it("the list is one run of five with no group head", () => {
    const { container } = view();
    expect([...container.querySelectorAll(".core-sect")].map((c) => c.querySelectorAll(".core-line").length)).toEqual([5]);
    expect(container.querySelector(".core-sect .core-h2, .core-secthead")).toBeNull();
  });
});

describe("Account: no red question mark, and the armed step looks armed", () => {
  const view = (extra = {}) => render(<AuthProvider><NotesProvider userId="u-sweep-acct"><AccountPage onBack={() => {}} onEditProfile={() => {}} onSignOut={() => {}} {...extra} /></NotesProvider></AuthProvider>);

  it("drops the head that repeated the page title", () => {
    const { container } = view();
    expect([...container.querySelectorAll(".sh2 .t")].map(norm)).not.toContain("Account");
  });

  it("the Redo Setup row never changes height (its grey line is always there) and takes the confirm amber once armed", () => {
    const { container } = view();
    const row = () => screen.getByText(/Redo Setup/).closest(".row")!;
    // THE ROW IS NOT TALLER THAN IT DRAWS (round 2 review: it reserved a 68px two-line box for a line it was not showing).
    expect(rule(".ruled .set-card > .set-row.set-armable"), "no reserved height").toBe("");
    expect(row().querySelector(".conn-meta")!.textContent).toBe("Your Data Stays");
    expect(row()).not.toHaveClass("set-armed");
    fireEvent.click(screen.getByText("Redo Setup"));
    expect(row()).toHaveClass("set-armed");
    expect(container.querySelector(".set-armed .conn-name")!.textContent).toBe("Tap Again to Redo Setup");
    expect(rule(".ruled .set-card > .set-row.set-armed .conn-name")).toMatch(/color:\s*var\(--warn\)/);
    expect(row().querySelector(".conn-meta")!.textContent, "the same line before and after the first tap").toBe("Your Data Stays");
  });

  it("Sign Out arms into the solid destructive slab, not the row it was", () => {
    view();
    const btn = () => screen.getByRole("button", { name: /Sign Out/ });
    expect(btn()).not.toHaveClass("armed");
    fireEvent.click(btn());
    expect(btn()).toHaveClass("armed");
    expect(rule(".row-signout.armed")).toMatch(/background-color:\s*var\(--sys-red\)/);
  });
});

describe("Head and DangerRow: a destructive capsule and its armed step", () => {
  it("a head with two actions draws them as one pair of capsules, with the destructive tones as classes", () => {
    const { container } = render(<Head label="Danger Zone" actions={[{ label: "Cancel", onClick: () => {} }, { label: "Erase Now", tone: "armed", onClick: () => {} }]} />);
    const caps = [...container.querySelectorAll(".sh2 .pill-action")];
    expect(caps.map(norm)).toEqual(["Cancel", "Erase Now"]);
    expect(caps[1]).toHaveClass("pill-armed");
    expect(caps[0]!.parentElement).toHaveClass("sec-left");
  });

  it("a count is a stateless number in ink, and a labelled one is allowed", () => {
    const { container } = render(<Head label="In the Tab Bar" count="3 of 5 Tabs" />);
    expect(container.querySelector(".n")).toHaveClass("set-n");
    expect(rule(".sh2 .n.set-n")).toMatch(/color:\s*var\(--tx-1\)/);
  });

  it("DangerRow takes the armed class", () => {
    render(<DangerRow icon="trash" label="Tap Again" onClick={() => {}} armed />);
    expect(screen.getByRole("button", { name: "Tap Again" })).toHaveClass("armed");
  });
});

// M4, "Show affected preferences before clearing. Keep only individually selected ones". The tap-again capsule is the sheet now.
// "Dave, 22 December 2026: where a pick and the current app disagree, the pick wins."
describe("Brain: Erase opens the list of what goes, and only what he turns on is kept", () => {
  beforeEach(() => { toast.resetToasts(); });
  const file = (text: string) => brain.file({ category: "fact", state: "LEARNED", text, why: "Said in chat", source: "manual-chat", linkedItemIds: ["t1"] } as never);
  let brain: BrainMemoryService;
  const Grab = () => { brain = useBrainMemory(); return null; };
  const view = () => render(<NotesProvider userId="u-sweep-brain"><Grab /><BrainSettingsPage onBack={() => {}} /></NotesProvider>);

  it("lists each one, keeps the chosen one standing alone and erases the rest", async () => {
    view();
    await file("Marco prefers email"); await file("Gate code is by the door");
    fireEvent.click(screen.getByRole("button", { name: "Erase Brain Data" }));
    fireEvent.click(await screen.findByRole("switch", { name: "Keep Marco prefers email" }));
    expect((await brain.list()).length, "nothing goes before the bar's own Erase").toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "Erase" }));
    await waitFor(async () => expect((await brain.list()).length).toBe(1));
    const [kept] = await brain.list();
    expect(kept!.data).toMatchObject({ text: "Marco prefers email", source: "brain", why: "", linkedItemIds: [] });
  });

  it("Cancel erases nothing", async () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Erase Brain Data" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Erase" })).toBeNull();
  });

  it("its messages carry no typed check mark", () => {
    const src = readFileSync(join(process.cwd(), "src/settings/BrainSettingsPage.tsx"), "utf8");
    expect(src).not.toMatch(/✓/);
  });
});

describe("Notifications: the way to turn the dead-looking Alerts switch on sits right under it, in short lines", () => {
  afterEach(() => vi.restoreAllMocks());

  it("the how-to is the note under the This Phone card, before the next head, and says only what the row does not", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    vi.spyOn(webPush, "currentStatus").mockResolvedValue("not-standalone");
    const { container } = render(<NotesProvider userId="u-sweep-notif"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText("Tap Share, then Add to Home Screen, then open HAiGEN from there");
    const heads = [...container.querySelectorAll(".sh2 .t")].map(norm);
    expect(heads[0]).toBe("This Phone");
    const phoneCard = container.querySelector(".set-card")!.closest(".pad-x")!;
    const note = phoneCard.nextElementSibling!;
    expect(note.querySelector(".input-hint"), "the note is the very next block").not.toBeNull();
    expect(note.nextElementSibling!.classList.contains("sh2"), "and the next block is the next head").toBe(true);
    // SAID ONCE (round 2 review): the row names the state, the note carries the steps, and neither repeats the other.
    const meta = norm(phoneCard.querySelector(".conn-meta"));
    expect(meta).toBe("Needs the Home Screen App");
    expect(norm(note), "the note is not the row's line again").not.toContain("Needs the Home Screen");
    expect(norm(note).toLowerCase()).not.toContain("add jarvis to your home screen");
  });

  it("a locked state the row names whole draws no note at all", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    vi.spyOn(webPush, "currentStatus").mockResolvedValue("no-sw");
    const { container } = render(<NotesProvider userId="u-sweep-notif-nosw"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText("Not Supported in This Browser");
    // The only foot on the page is the Email card's (2026-10-12), which says where email alerts arrive: none under Alerts.
    expect([...container.querySelectorAll(".input-hint")].map(norm), "the row said it; a second line would say it twice").toEqual([emailFoot(false)]);
  });

  it("no switch line wraps a sentence: each is a short fragment", async () => {
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    const { container } = render(<NotesProvider userId="u-sweep-notif2"><NotificationsPage onBack={() => {}} /></NotesProvider>);
    await screen.findByText("Email Alerts");
    for (const m of container.querySelectorAll(".set-row .conn-meta")) {
      const t = norm(m);
      if (t.startsWith("Add HAiGEN")) continue; // the locked reason, with the how-to right under it
      expect(t.length, t).toBeLessThanOrEqual(36);
    }
    expect(container.textContent).not.toContain("What Tomorrow Morning Means");
  });

  it("webNote carries no dot typed in it, for any state", () => {
    for (const s of ["no-sw", "not-standalone", "no-push", "denied", "no-key", "off", "on"] as const) expect(webNote(s), s).not.toContain("·");
    // While it is still checking, the row says "Checking" and there is no note under it to say it again.
    expect(webNote(null)).toBe("");
    // A note never repeats the row's own line: every locked state that has a row line says nothing, or only what is new.
    for (const s of ["no-sw", "no-push", "no-key"] as const) expect(webNote(s), s + " is named whole on the row").toBe("");
  });
});

describe("Appearance: the choice is shown, and the note belongs to the row it is about", () => {
  it("draws a Preview on the real task row anatomy, with an event beside it, and no false line on Text Size", () => {
    const { container } = render(<AppearanceProvider><AppearancePage onBack={() => {}} /></AppearanceProvider>);
    // AMENDED 2026-12-17 (Dave's write-in, "I want the option to have a tv guide scroll"): the Today head with the TV Guide Scroll switch.
    // fine:88 (Dave, 22 December 2026: where a pick and the current app disagree, the pick wins): Hide Money Amounts sits under its own head.
    expect([...container.querySelectorAll(".sh2 .t")].map(norm)).toEqual(["Display", "Today", "Money", "Preview"]);
    const size = screen.getByText("Text Size").closest(".row")!;
    expect(size.querySelector(".conn-meta"), "the line that contradicted the value is gone").toBeNull();
    // THE SAMPLE IS THE REAL ROWS (round 2 review): a task with its ring and its amber due word, and an event with its sky glyph.
    const rows = [...container.querySelectorAll(".set-preview .task-row")];
    expect(rows.length, "a task row and an event row").toBe(2);
    for (const r of rows) expect(r.getAttribute("aria-hidden")).toBe("true");
    expect(rows[0]!.querySelector(".task-check"), "the task's own ring").not.toBeNull();
    expect(rows[0]!.querySelector(".fact.warn")).not.toBeNull();
    expect(rows[1]!.querySelector(".ic.cat-fg-sky"), "the event's glyph wears the event's sky").not.toBeNull();
    // One note, and it sits under the Preview card, saying it is a sample.
    const notes = [...container.querySelectorAll(".input-hint")];
    expect(notes.length).toBe(1);
    expect(notes[0]!.closest(".pad-x")!.previousElementSibling!.contains(container.querySelector(".set-preview")), "the sample note is the block right under the Preview card").toBe(true);
  });
});


describe("AI Control: short lines, a visible radio, no placeholder section, no jargon", () => {
  const view = () => render(<NotesProvider userId="u-sweep-ai"><AIControlPage onBack={() => {}} /></NotesProvider>);

  it("every level's line fits one short line, and 'Everything' no longer strands 'Send'", () => {
    const { container } = view();
    const metas = [...container.querySelectorAll('[role="radio"] .conn-meta')].map(norm);
    expect(metas.length).toBe(4);
    expect(metas[0]).toBe("Acts with Undo, You Still Send");
    for (const m of metas) expect(m.length, m).toBeLessThanOrEqual(32);
  });

  it("the per-feature default says what it means, not the build's own word", () => {
    const { container } = view();
    expect(container.textContent).not.toContain("Match Master");
    expect(container.textContent).toContain("Same as AI Level");
  });

  it("What Ran is not drawn while nothing has been counted (no 'Not Tracked' placeholder)", () => {
    const { container } = view();
    expect([...container.querySelectorAll(".sh2 .t")].map(norm)).not.toContain("What Ran");
    expect(container.textContent).not.toContain("Not Tracked");
  });

  it("the selected radio is the tap red and the unselected ring is the visible grey", () => {
    expect(rule(".ruled .set-card .radio.on")).toMatch(/border-color:\s*var\(--tint\)/);
    expect(rule(".ruled .set-card .radio.on::after")).toMatch(/background:\s*var\(--tint\)/);
    expect(rule(".ruled .set-card .radio")).toMatch(/border-color:\s*var\(--tx-4\)/);
  });
});

describe("Empty states are crafted (D9): a glyph in its type's colour, a title, one warm line", () => {
  const glyphed = (box: Element | null) => {
    expect(box, "the empty state is drawn").not.toBeNull();
    expect(box!.querySelector(".empty-icon svg")).not.toBeNull();
    expect(box!.querySelector(".empty-icon")!.className).toMatch(/cat-fg-/);
    expect(box!.querySelectorAll(".empty-sub")).toHaveLength(1);
    expect(box!.querySelector(".empty-title")!.textContent!.length).toBeGreaterThan(0);
  };

  it("What JARVIS Learned", async () => {
    const { container } = render(<NotesProvider userId="u-sweep-learned"><WhatItRemembersPage onBack={() => {}} /></NotesProvider>);
    await waitFor(() => expect(container.querySelector(".empty-state")).not.toBeNull());
    glyphed(container.querySelector(".empty-state"));
    expect(norm(container.querySelector(".empty-title"))).toBe("Nothing Learned Yet");
    expect(norm(container.querySelector(".empty-sub"))).toBe("It Learns When You Correct It Twice or Tell It Something");
  });

  it("What JARVIS Learned: the long page name breaks evenly when it wraps", () => {
    const { container } = render(<NotesProvider userId="u-sweep-learned2"><WhatItRemembersPage onBack={() => {}} /></NotesProvider>);
    expect(container.querySelector(".core-title")).toHaveTextContent("What It Remembers");
    expect(readFileSync("src/styles/corePage.css", "utf8").match(/^\.core-title \{[^}]*\}/m)![0]).toMatch(/text-wrap:\s*balance/);
  });



  it("Booking: the two empty states and the head capsules that fill them", async () => {
    const { container } = render(<BookingPage onBack={() => {}} readLinkImpl={async () => null} readBookingsImpl={async () => []} readDaysOffImpl={async () => []} saveDaysOffImpl={async (d: string[]) => d} />);
    await screen.findByText("No Link Yet");
    const boxes = [...container.querySelectorAll(".empty-state")];
    expect(boxes.map((b) => norm(b.querySelector(".empty-title")))).toEqual(["No Link Yet", "No Days Off"]);
    for (const b of boxes) glyphed(b);
    expect(screen.getByRole("button", { name: "Add a Day Off" }).closest(".sh2")).not.toBeNull();
  });

  it("Connections: Google Setup Required says why, in one line", () => {
    const { container } = render(
      <NotesProvider userId="u-sweep-conn"><GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => ({}) as never}><ConnectionsPage configured={false} /></GoogleSessionProvider></NotesProvider>,
    );
    glyphed(container.querySelector(".empty-state"));
    // THE ENGINEERING WORDS ARE GONE (round 2 review: "This Build" is developer vocabulary, and the card was a dead end).
    expect(norm(container.querySelector(".empty-title"))).toBe("Google Is Not Connected Yet");
    expect(norm(container.querySelector(".empty-sub"))).toBe("Mail and Calendar Join Once Sign-In Opens");
    expect(container.textContent).not.toMatch(/This Build|Switched On/);
    // The ONE empty state is bare, not boxed in a card (the same as Email Sections and What JARVIS Learned).
    expect(container.querySelector(".card .empty-state"), "no card around it").toBeNull();
  });

  it("Connections wears the one Settings header: the shared page header, not its own taller bar and title", () => {
    const { container } = render(
      <NotesProvider userId="u-sweep-conn2"><GoogleSessionProvider requestToken={async () => "tok"} makeApi={() => ({}) as never}><ConnectionsPage configured={false} /></GoogleSessionProvider></NotesProvider>,
    );
    expect(container.querySelector(".pagebar")).not.toBeNull();
    // Its name is the Settings line's own since 26 December 2026 (the sidebar's word for a page is the page's own name).
    expect(container.querySelector(".core-title")!.textContent).toBe("Where Your Information Comes From");
    expect(container.querySelector(".nav-bar, .nav-large"), "the page's own header is gone").toBeNull();
  });
});

describe("Booking: seven days in one row and four lengths in one row, whole", () => {
  const view = () => render(<BookingPage onBack={() => {}} readLinkImpl={async () => null} readBookingsImpl={async () => []} readDaysOffImpl={async () => []} saveDaysOffImpl={async (d: string[]) => d} />);

  it("the days are seven equal cells in a grid, not a scrolling chip strip that fades the seventh", () => {
    const { container } = view();
    const days = screen.getByRole("group", { name: "Days you take bookings" });
    expect(days).toHaveClass("set-grid", "set-grid-days");
    expect(days.classList.contains("chip-row")).toBe(false);
    expect(days.querySelectorAll(".chip").length).toBe(7);
    expect(rule(".ruled .set-grid-days")).toMatch(/repeat\(7,/);
    expect(container.querySelectorAll(".chip-row").length, "no scroller left on this page").toBe(0);
  });

  it("the four slot lengths are four equal columns, none orphaned on a second line", () => {
    view();
    const slots = screen.getByRole("group", { name: "Slot length" });
    expect(slots).toHaveClass("set-grid-slots");
    expect([...slots.querySelectorAll(".chip")].map(norm)).toEqual(["15 Min", "30 Min", "45 Min", "60 Min"]);
    expect(rule(".ruled .set-grid-slots")).toMatch(/repeat\(4,/);
  });

  it("the off track of a switch is a visible warm grey in light", () => {
    expect(CSS).toMatch(/--switch-off:\s*#[0-9A-Fa-f]{6}/);
    expect(rule(".switch.off")).toMatch(/var\(--switch-off/);
  });
});

describe("Feedback Style: one note per card, no typed dots, and Accountability says it once", () => {
  it("the source carries no dot typed into a note", () => {
    const src = readFileSync(join(process.cwd(), "src/settings/FeedbackStylePage.tsx"), "utf8");
    expect(src).not.toMatch(/<Foot>[^<]*\\u00b7/);
    expect(src).not.toMatch(/value="Private"/);
  });
});

describe("Areas: the icon and the area's mark are inside the tap, the sheet says Area, and the picked colour is ringed in ink with a check", () => {
  const cats = [
    { id: "a", data: { name: "Work", color: "blue", icon: "briefcase" } },
    { id: "b", data: { name: "Family", color: "pink", icon: "heart" } },
  ] as never;

  // The coloured tile went on 26 December 2026: "one icon set, regular weight, in ink. Colour is for ... an area's dot" (Dave, 23 December).
  it("each reorder row holds its icon in ink, its area's mark, its name and a chevron, all inside the tap", () => {
    const { container } = render(<CategoriesPage categories={cats} onEdit={() => {}} onAdd={() => {}} onBack={() => {}} onReorder={() => {}} />);
    const rows = [...container.querySelectorAll(".reorder-row")];
    expect(rows.length).toBe(2);
    for (const r of rows) {
      const press = r.querySelector(":scope > .row-press")!;
      expect(press, "the wrapper").not.toBeNull();
      expect(press.firstElementChild, "the icon leads").toHaveClass("core-line-glyph");
      expect(press.querySelector(".hg-edge"), "the area's own colour, as its mark").not.toBeNull();
      expect(press.querySelector(".chev"), "a tap cue before the handle").not.toBeNull();
      expect(r.querySelector(".sec-ico"), "no coloured tile").toBeNull();
    }
    expect(norm(container.querySelector(".sh2 .n"))).toBe("2");
    expect(container.querySelector(".sh2 .n")).toHaveClass("set-n");
  });

  it("the sheet speaks of areas throughout, and the kind is spelled out", () => {
    render(<CategorySheet mode="edit" initial={{ name: "Work", kind: "org" }} onSave={() => {}} onDelete={() => {}} onCancel={() => {}} />);
    expect(screen.getByText("Delete Area")).toBeInTheDocument();
    expect(screen.queryByText("Delete Category")).toBeNull();
    expect(screen.getByLabelText("Kind")).toHaveTextContent("Organization");
    expect(screen.getByText("Pause This Area")).toBeInTheDocument();
    expect(screen.getByText("Follow My Work Hours")).toBeInTheDocument();
    // the two season tiles are the one neutral colour, and each line is always the same sentence
    const tiles = [...document.querySelectorAll(".xs-row .row-ico")].filter((t) => /nav-tile-graphite/.test(t.className));
    expect(tiles.length, "Kind and both season rows share the one neutral tile").toBeGreaterThanOrEqual(3);
    expect(document.querySelector(".nav-tile-sand, .nav-tile-blue"), "no unrelated tile colours").toBeNull();
    expect(screen.queryByText("In Season")).toBeNull();
    expect(screen.queryByText("Any Hour")).toBeNull();
  });

  it("the picked swatch carries a drawn check, and its ring is ink, never the brand red", () => {
    render(<CategorySheet mode="new" initial={{ color: "green" }} onSave={() => {}} onCancel={() => {}} />);
    const picked = screen.getByRole("button", { name: "green" });
    expect(picked).toHaveClass("sel");
    expect(picked.querySelector("svg")).not.toBeNull();
    expect(screen.getByRole("button", { name: "blue" }).querySelector("svg")).toBeNull();
    expect(rule(".swatch.sel")).toMatch(/outline-color:\s*var\(--tx-1\)/);
  });

  it("the area's name is ink at the name weight", () => {
    render(<CategorySheet mode="new" onSave={() => {}} onCancel={() => {}} />);
    expect(document.querySelector(".xs-row-name .xs-input")).not.toBeNull();
    expect(rule(".form-sheet .xs-row-name .xs-input")).toMatch(/color:\s*var\(--tx-1\)/);
  });
});

describe("The sheet's Save is the one filled primary, the same in both themes", () => {
  // AMENDED 2026-12-17 (Dave, P1 wrap-up ruling 8, "Mono, his catalog pick (tone:action, #101010 / #FFFFFF)"): the Save pill is the action fill
  // (white in dark, #101010 in light) with the opposite ink on it, --on-accent-fill; it was a red pill with literal white ink.
  it("a filled action pill with the action's own ink, the same in both themes, and the dark-only white override is gone", () => {
    const save = rule(".form-sheet .sheet-bar-save");
    expect(save).toMatch(/background-color:\s*var\(--accent-fill\)/);
    expect(save).toMatch(/color:\s*var\(--on-accent-fill\)/);
    expect(save).toMatch(/border-radius:\s*var\(--r-pill\)/);
  });

  it("Cancel and Save take the same width, so the title stays centred", () => {
    expect(rule(".sheet-bar-cancel")).toMatch(/min-width/);
    expect(rule(".sheet-bar-save")).toMatch(/min-width/);
  });
});

describe("Notes editor: the title is the large title, the next-event line has its glyph, and the footer anchors", () => {
  it("the note title takes the page-title scale and breaks evenly", () => {
    const body = rule(".doc-write .doc-title");
    expect(body).toMatch(/font-size:\s*var\(--t-h1\)/);
    expect(body).toMatch(/text-wrap:\s*balance/);
  });

  it("the word count pins to the foot and the writing area no longer pushes the footer a third of a screen away", () => {
    expect(rule(".screen-editor .doc-count")).toMatch(/margin-top:\s*auto/);
    expect(rule(".screen-editor .doc-write .doc-pm")).toMatch(/min-height:\s*12em/);
  });

  it("the fold chevron has a 44px target and a readable ink", () => {
    expect(rule(".doc-pm .doc-fold")).toMatch(/height:\s*44px/);
    expect(rule(".doc-pm .doc-fold::before")).toMatch(/var\(--tx-3\)/);
  });
});

describe("Onboarding's intro: one wordmark, one edge, one card surface", () => {
  it("the J is the brand red in both themes, the eyebrow loses its second indent, the privacy card wears the card's surface", () => {
    expect(rule(".ob-brand .jr")).toMatch(/color:\s*var\(--accent-glyph\)/);
    expect(rule(".ob-body > .grp")).toMatch(/padding-left:\s*0/);
    expect(rule(".ob-screen .ob-privacy")).toMatch(/var\(--surface-1\)/);
  });
});

describe("Profile: a typed name looks typed", () => {
  it("fields are ink with the readable grey for their hint, and the Name sits in a quiet well", () => {
    expect(rule(".ruled .set-field")).toMatch(/color:\s*var\(--tx-1\)/);
    expect(rule(".ruled .set-field::placeholder")).toMatch(/color:\s*var\(--tx-3\)/);
    expect(rule(".ruled .set-field.set-field-well")).toMatch(/background-color:\s*var\(--press-3\)/);
  });
});
