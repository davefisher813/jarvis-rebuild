// @vitest-environment jsdom
//
// THE FORM (Dave, 2026-12-22: "conversation first, one screen. The app opens on one huge chat screen. That screen is the app. Everything else,
// every page and list and setting, lives in the pop-out sidebar and opens from there."). Held on the real shell.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useChat, useOptionalLedger } from "../data/NotesProvider";
import { todayISO } from "../tasks/grouping";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import AppShell from "./AppShell";
import { workFirst } from "./Sidebar";
import { recentSearches } from "../search/recent";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
(Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};
beforeEach(() => localStorage.clear());
afterEach(cleanup);

let chat: ReturnType<typeof useChat>, ledger: ReturnType<typeof useOptionalLedger>;
function Grab() { chat = useChat(); ledger = useOptionalLedger(); return null; }
const open = (user: string) => render(<AppearanceProvider><AuthProvider><NotesProvider userId={user}><Grab /><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
const atChat = () => waitFor(() => expect(document.querySelector("#chat-dock-host textarea")).not.toBeNull(), { timeout: 8000 });
const menu = async () => { fireEvent.click(await screen.findByRole("button", { name: /^Menu/ }, { timeout: 8000 })); return within(await screen.findByRole("dialog")); };
/** Its line is in Settings and in the search, not on the menu. */
const arrange = (side: { getByRole: typeof screen.getByRole; getByText: typeof screen.getByText }) => {
  fireEvent.change(side.getByRole("textbox"), { target: { value: "arrange the" } });
  fireEvent.click(side.getByText("Arrange the Sidebar"));
};

describe("the conversation is the app", () => {
  it("opens on the conversation alone: nothing stacked on it, the box is there once, and there is nothing to go back to", async () => {
    open("u-form-1");
    await atChat();
    // Dave, 23 December 2026, 12:41 AM: "Nothing stacked on top of it. No greeting dashboard, no Needs You block, no Your Day, no Briefing, no
    // Goals/Projects/Health sections, no While You Were Away on the opening screen. The conversation starts at the top."
    expect(document.querySelectorAll(".app-scroll h1, .app-scroll h2, .app-scroll .sh2, .app-scroll .core-hero")).toHaveLength(0);
    expect(document.querySelectorAll("#chat-dock-host textarea")).toHaveLength(1);
    expect(document.querySelector(".return-pill")).toBeNull();
    expect(screen.getByRole("button", { name: "New Chat" })).toBeInTheDocument();
  }, 40_000);

  it("every place, his areas, what is remembered and every setting are in the sidebar", async () => {
    open("u-form-2");
    const side = await menu();
    await side.findByText("Health & Wellness");
    // The doors and their order are Dave's (25 December 2026, relayed in the Room by Alfred), The Room first in the AI Hub, and there is no
    // door for the conversation: that is the app. Which doors stand open the first time was Duet's own call (the AI Hub alone); since
    // 28 December 2026 ("Everything should be EASY for users.") the doors that hold his own things stand open too, so every list is one tap.
    const places = [...document.querySelectorAll('[aria-label="Your Doors"] > *')].map((n) => n.querySelector(".side-words")?.textContent);
    const shown = [...document.querySelectorAll('[aria-label="Your Doors"] .side-words')].map((n) => n.textContent);
    for (const l of ["The Room", "Needs You", "Full Day and Tasks", "All Tasks", "Schedule", "Reminders", "Waiting On", "Goals", "Projects", "Notes", "Contacts", "Decisions"]) expect(shown, `${l} is in view with nothing unfolded`).toContain(l);
    // Four doors since 30 December 2026: Email went inside My Day, beside Needs You and Waiting On, and Finances inside Your Life, first under
    // All Areas (the team's call of 26 December; Dave: "Get it all done."). They were the last two doors, each opening one page.
    expect(places).toEqual(["AI Hub", "My Day", "Health & Wellness", "Your Life"]);
    const under = (door: string) => [...document.querySelectorAll(`[aria-label="Your Doors"] > [aria-label="${door}"] > .side-line .side-words`)].map((n) => n.textContent);
    expect(under("My Day")).toEqual(["My Day", "Needs You", "Full Day and Tasks", "All Tasks", "Schedule", "Reminders", "Waiting On", "Email"]);
    expect(under("Your Life").slice(0, 3)).toEqual(["Your Life", "All Areas", "Finances"]);
    // And the rule itself, read off the menu whatever the doors are named: no door that opens one page stands above a door that unfolds.
    const unfolds = [...document.querySelectorAll('[aria-label="Your Doors"] > *')].map((n) => n.getAttribute("role") === "group");
    expect(unfolds).toHaveLength(4);
    expect(unfolds.slice(0, unfolds.lastIndexOf(true) + 1)).not.toContain(false);
    for (const l of ["Health & Wellness", "About You"]) fireEvent.click(side.getByText(l));
    fireEvent.click(side.getByRole("button", { name: "Unfold What HAiGEN Knows" }));
    // THE DOOR NAMED FOR HIS HEALTH OPENS ON HIS HEALTH (E14, 28 December 2026): its first line is the Health area's own page, then Training.
    const lines = [...document.querySelectorAll('[aria-label="Your Doors"] .side-words')].map((n) => n.textContent);
    const well = lines.indexOf("Health & Wellness");
    expect(lines.slice(well + 1, well + 4)).toEqual(["Health", "Training", "AI Coach Chat"]);
    for (const l of ["The Room", "Assistants", "Needs You", "Full Day and Tasks", "All Tasks", "Reminders", "Schedule", "Training", "AI Coach Chat", "Brain", "All Areas", "Goals", "Projects", "Waiting On", "Notes", "Contacts", "Decisions", "Your Routine", "Life Philosophy", "How You Write", "Values", "Insights"]) {
      expect(side.getAllByText(l), l).toHaveLength(1);
    }
    // One door to the settings, the gear by his name; the search still finds each by name, and Quick Capture with them.
    expect(side.getByRole("button", { name: "Settings" })).toBeInTheDocument();
    // Settings' five wear their own names since 26 December 2026 (You, Your Subscription, ...); "Account" and "Connections" are words that find them.
    for (const l of ["Main Conversation", "New Chat", "Quick Capture", "Arrange the Sidebar", "Your Subscription", "Appearance", "Where Your Information Comes From", "Your Data", "Voice and Speaking", "AI Control", "What HAiGEN May Do", "Arrange Needs You", "Design Picks", "System"]) {
      expect(side.queryByText(l), l).toBeNull();
      fireEvent.change(side.getByRole("textbox"), { target: { value: l } });
      expect(side.getByText(l), l).toBeInTheDocument();
      fireEvent.change(side.getByRole("textbox"), { target: { value: "" } });
    }
    // A page that changed its name, or left Settings, is still found by the word he knew it by.
    for (const [old, now] of [["Account", "You"], ["Connections", "Where Your Information Comes From"], ["AI Permissions", "What HAiGEN May Do"], ["Notifications", "When It Interrupts You"], ["Spending Limit", "Your Subscription"], ["Delete Account", "Your Data"]] as const) {
      fireEvent.change(side.getByRole("textbox"), { target: { value: old } });
      expect(side.getAllByText(now, { selector: ".side-words" }).length, `${old} finds ${now}`).toBeGreaterThan(0);
      fireEvent.change(side.getByRole("textbox"), { target: { value: "" } });
    }
    expect(screen.getByRole("button", { name: "Quick Capture", hidden: true }).closest(".shell-bar"), "in the bar, over nothing he types").not.toBeNull();
  }, 40_000);

  it("Work leads his areas under Your Life, and the rest keep the order he saved", () => {
    // "Your Life, Work first" (the settled order). His saved order is read, never written: the area page still lists them his way.
    const saved = ["Family", "Health", "Friends", " work ", "VYZN"].map((name) => ({ name }));
    expect(workFirst(saved).map((a) => a.name)).toEqual([" work ", "Family", "Health", "Friends", "VYZN"]);
    expect(workFirst([{ name: "Homework" }, { name: "Family" }]).map((a) => a.name)).toEqual(["Homework", "Family"]);
    expect(saved.map((a) => a.name)).toEqual(["Family", "Health", "Friends", " work ", "VYZN"]);
  });

  it("a place opens over it with no box of its own, and the way back returns", async () => {
    open("u-form-3");
    const side = await menu();
    fireEvent.click(side.getByText("Schedule"));
    const back = await screen.findByRole("button", { name: "Conversation" }, { timeout: 8000 });
    expect(document.querySelector("#chat-dock-host"), "never over a page that is still loading").not.toBeVisible();
    await waitFor(() => expect(document.querySelector("#chat-dock-host textarea")).toBeNull(), { timeout: 8000 });
    fireEvent.click(back);
    await atChat();
  }, 40_000);

  it("a hidden line leaves the list, is still found by the search, and what needs him cannot be hidden", async () => {
    open("u-form-4");
    const side = await menu();
    arrange(side);
    expect(side.queryByRole("button", { name: "Needs You in the Sidebar" })).toBeNull();
    fireEvent.click(side.getByRole("button", { name: "Email in the Sidebar" }));
    fireEvent.click(side.getByRole("button", { name: "Schedule as the Shortcut" }));
    fireEvent.click(side.getByText("Done Arranging"));
    expect(side.queryByText("Email")).toBeNull();
    expect(side.getAllByText("Schedule")).toHaveLength(2);
    fireEvent.change(side.getByRole("textbox"), { target: { value: "email" } });
    expect(side.getByText("Email")).toBeInTheDocument();
  }, 40_000);

  // The fold is Duet's on Dave's "You decide", 24 December 2026 (PICK-LEDGER.md).
  it("a door shows its pages when it is pressed and stays the way he left it; a door of one page opens it", async () => {
    open("u-form-fold");
    const side = await menu();
    // The first time, the doors that hold his own things stand open (28 December 2026). A door he presses folds, and stays folded.
    for (const l of ["Schedule", "Reminders", "All Tasks", "Goals", "Notes"]) expect(side.getByText(l), l).toBeInTheDocument();
    fireEvent.click(side.getByRole("button", { name: /^My Day/ }));
    for (const l of ["Schedule", "Reminders", "All Tasks"]) expect(side.queryByText(l), l).toBeNull();
    fireEvent.click(side.getByText("Goals"));
    fireEvent.click(await screen.findByRole("button", { name: "Conversation" }, { timeout: 8000 }));
    const again = await menu();
    expect(again.getByRole("button", { name: /^My Day/ })).toHaveAttribute("aria-expanded", "false");
    expect(again.queryByText("Schedule")).toBeNull();
    expect(again.getByText("Goals")).toBeInTheDocument();
    const say = (value: string) => fireEvent.change(again.getByRole("textbox"), { target: { value } });
    for (const [q, l] of [["brain", "Brain"], ["room", "The Room"], ["new ch", "New Chat"], ["mail", "Email"], ["communications", "Email"], ["money", "Finances"], ["tasks", "Full Day and Tasks"], ["tasks", "All Tasks"], ["to-do", "All Tasks"], ["main", "Main Conversation"]] as const) { say(q); expect(again.getByText(l), q).toBeInTheDocument(); }
    say("");
    fireEvent.click(again.getByText("The Room"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("tab", { name: "The Room" }), "one tap from the menu to the Room").toHaveAttribute("aria-selected", "true");
  }, 40_000);

  // All Tasks is a new line under My Day (Dave, 28 December 2026: "And where is the full task list"). On a phone where My Day was folded
  // it would have arrived out of sight, so the door is unfolded once; folded again, it stays folded.
  it("a phone with folds of its own is shown the new line once, and what he folds after that stays folded", async () => {
    localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ hidden: [], shortcut: null, doors: ["hub"], met: ["messages", "money"] }));
    open("u-form-newline");
    const side = await menu();
    expect(side.getByText("All Tasks")).toBeInTheDocument();
    expect(side.queryByText("Goals"), "his other folds are as he left them").toBeNull();
    expect(JSON.parse(localStorage.getItem("jarvis.sidebar.v1")!)).toMatchObject({ doors: ["hub", "myday"], met: ["messages", "money", "tasks"] });
    fireEvent.click(side.getByRole("button", { name: /^My Day/ }));
    expect(side.queryByText("All Tasks")).toBeNull();
    expect(JSON.parse(localStorage.getItem("jarvis.sidebar.v1")!)).toMatchObject({ doors: ["hub"], met: ["messages", "money", "tasks"] });
    fireEvent.click(side.getByText("The Room"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const again = await menu();
    expect(again.queryByText("All Tasks")).toBeNull();
  }, 40_000);

  // Email and Finances were doors of their own. On a phone where he had folded My Day and Your Life they would have looked gone.
  it("Email and Finances are in view the first time after they moved inside, and a door he folds after that stays folded", async () => {
    localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ hidden: [], shortcut: null, doors: [], met: ["tasks"] }));
    open("u-form-moved");
    const side = await menu();
    expect(side.getByText("Email")).toBeInTheDocument();
    expect(side.getByText("Finances")).toBeInTheDocument();
    fireEvent.click(side.getByRole("button", { name: /^Your Life/ }));
    expect(side.queryByText("Finances")).toBeNull();
    expect(JSON.parse(localStorage.getItem("jarvis.sidebar.v1")!)).toMatchObject({ doors: ["myday"], met: ["tasks", "messages", "money"] });
  }, 40_000);

  it("the bills that are due are said on Your Life while it is folded, and on Finances when it is open", async () => {
    open("u-form-bills");
    await waitFor(() => expect(ledger).toBeTruthy());
    expect((await ledger!.addBill({ vendor: "Electric", amount: "95.00", dueDate: todayISO() })).ok).toBe(true);
    const side = await menu();
    const fact = (label: string) => [...document.querySelectorAll('[aria-label="Your Doors"] .side-line')].find((n) => n.querySelector(".side-words")?.textContent === label)?.querySelector(".side-fact")?.textContent;
    await waitFor(() => expect(fact("Finances")).toBe("1 Bill"), { timeout: 8000 });
    expect(fact("Your Life"), "said once").toBeUndefined();
    fireEvent.click(side.getByRole("button", { name: /^Your Life/ }));
    expect(fact("Your Life")).toBe("1 Bill");
  }, 40_000);

  it("a line he hides does not take the ones inside it along", async () => {
    open("u-form-hide");
    const side = await menu();
    arrange(side);
    fireEvent.click(side.getByRole("button", { name: "What HAiGEN Knows in the Sidebar" }));
    fireEvent.click(side.getByText("Done Arranging"));
    expect(side.queryByText("What HAiGEN Knows")).toBeNull();
    expect(side.getByText("Insights")).toBeInTheDocument();
  }, 40_000);

  it("a separate chat keeps its own words, and none of them land in the main one", async () => {
    open("u-form-5");
    await atChat();
    await chat.in("t1").append({ role: "user", text: "Plan the garage" });
    const side = await menu();
    fireEvent.click(await side.findByText("Plan the garage"));
    expect((await screen.findAllByText("Plan the garage")).length).toBeGreaterThan(0);
    expect((await chat.in(null).list()).map((m) => m.data.text)).not.toContain("Plan the garage");
  }, 40_000);
});

describe("the way back to the conversation", () => {
  it("is at the top left of a separate chat too, by the same name, and goes to the main one", async () => {
    open("u-form-back");
    await atChat();
    await chat.in("t3").append({ role: "user", text: "Plan the garage" });
    const side = await menu();
    fireEvent.click(await side.findByText("Plan the garage"));
    fireEvent.click(await screen.findByRole("button", { name: "Conversation" }, { timeout: 8000 }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Conversation" })).toBeNull(), { timeout: 8000 });
    await atChat();
    expect(document.querySelector(".app-scroll")?.textContent).not.toContain("Plan the garage");
  }, 40_000);

  // Arrange the Sidebar left Settings with the closed five (26 December 2026). It stands on the System page, which the menu's search finds, and
  // it still opens the menu ready to arrange.
  it("the System page opens the menu ready to arrange, and Settings holds no such line", async () => {
    open("u-form-arrange");
    const side = await menu();
    fireEvent.change(side.getByRole("textbox"), { target: { value: "System" } });
    fireEvent.click(side.getByText("System"));
    // The page can still be settling when its row is first found, so the tap is on the row that is standing.
    await waitFor(() => { fireEvent.click(screen.getByText("Arrange the Sidebar", { selector: ".conn-name" })); expect(screen.getByText("Done Arranging")).toBeInTheDocument(); }, { timeout: 8000 });
  }, 40_000);

  // Alfred, 27 December 2026: the month's report could not be found by "Monthly", "Monthly Review" or "Review". No screen
  // calls it that; it is on Insights, so the search finds Insights by those words.
  it("the month's report is found by the words a person reaches for", async () => {
    open("u-form-month");
    const side = await menu();
    for (const said of ["Monthly", "Monthly Review", "Review", "Report"]) {
      fireEvent.change(side.getByRole("textbox"), { target: { value: said } });
      await waitFor(() => expect(side.getByText("Insights"), said).toBeInTheDocument());
    }
  }, 40_000);
});

describe("recent searches (the standard audit, item 49)", () => {
  it("a search he opened is offered next time, one tap runs it again, and another account sees none of it", async () => {
    localStorage.removeItem("jarvis.recent-searches");
    open("u-form-7");
    let side = await menu();
    const box = () => side.getByLabelText("Search Everything");
    fireEvent.focus(box());
    expect(side.queryByText("Recent Searches"), "nothing searched yet").toBeNull();
    fireEvent.change(box(), { target: { value: "dentist" } });
    fireEvent.click(await side.findByText(/Ask HAiGEN About/));
    side = await menu();
    expect(side.queryByText("Recent Searches"), "never before he reaches for the box").toBeNull();
    fireEvent.focus(box());
    fireEvent.click(side.getByText("dentist"));
    expect(box()).toHaveValue("dentist");
    expect(recentSearches("someone-else")).toEqual([]);
  }, 40_000);
});

describe("R1: deleting a chat keeps the record of what was done in it", () => {
  it("the words go, a plain receipt stays, and Undo material goes with the words", async () => {
    open("u-form-6");
    await atChat();
    const t = chat.in("t2");
    await t.append({ role: "user", text: "secret words" });
    await t.append({ role: "jarvis", text: "Added: Call Henry", provenance: { kind: "action", operation: { id: "r9", tool: "create_task", state: "saved" } } });
    await chat.deleteThread("t2");
    expect(await t.list()).toEqual([]);
    const kept = await chat.receipts();
    expect(kept.map((m) => m.data.text)).toEqual(["Task Added"]);
    expect(JSON.stringify(kept)).not.toMatch(/secret words|Henry/);
  }, 40_000);
});
