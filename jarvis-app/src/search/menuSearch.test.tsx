// @vitest-environment jsdom
//
// THE MENU'S SEARCH (E4; Dave, 28 December 2026: "Everything should be EASY for users."). The real shell and the real sidebar over the
// app's own stand-in store: kind chips that narrow the hits where they stand, a state and a time read out of the words, every hit listed
// in the menu with nothing handed to the conversation, and what is recent before a letter is typed. No date is written here.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor, within, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useOptionalNotes, useSchedule, useTasks, useLedger, useMoney, useOptionalFiles, useStore } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import AppShell from "../shell/AppShell";
import { todayISO } from "../tasks/grouping";
import { openedLately } from "./opened";
import { notifyFreshLists } from "../data/store";
import { ENTITY_NOTE } from "../notes/types";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { FIRST_SHOWN } from "./kinds";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
(Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};
beforeEach(() => localStorage.clear());
afterEach(cleanup);

let tasks: ReturnType<typeof useTasks>, schedule: ReturnType<typeof useSchedule>, notes: ReturnType<typeof useOptionalNotes>;
let store: ReturnType<typeof useStore>, ledger: ReturnType<typeof useLedger>, money: ReturnType<typeof useMoney>, files: ReturnType<typeof useOptionalFiles>;
function Grab() { store = useStore(); ledger = useLedger(); money = useMoney(); files = useOptionalFiles(); tasks = useTasks(); schedule = useSchedule(); notes = useOptionalNotes(); return null; }
const open = (user: string) => render(<AppearanceProvider><AuthProvider><NotesProvider userId={user}><Grab /><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
const menu = async () => { fireEvent.click(await screen.findByRole("button", { name: /^Menu/ }, { timeout: 8000 })); return within(await screen.findByRole("dialog", { name: "Everything in HAiGEN" })); };
type Side = Awaited<ReturnType<typeof menu>>;
const box = (side: Side) => side.getByLabelText("Search Everything");
const type = (side: Side, words: string) => fireEvent.change(box(side), { target: { value: words } });
/** The names of the hits drawn under a head, in order. */
const under = (head: string) => [...(document.querySelector(`.side-sect[aria-label="${head}"]`)?.querySelectorAll(".side-hit-body > .side-words") ?? [])].map((n) => n.textContent);
const chip = (side: Side, name: string) => within(side.getByRole("group", { name: "Kind" })).getByRole("button", { name });

async function seed() {
  await waitFor(() => expect(tasks).toBeTruthy(), { timeout: 8000 });
  const sent = await tasks.createTask("Send the invoice");
  const done = await tasks.createTask("Invoice the printer");
  await tasks.toggleDone(done!);
  await tasks.createReminder("Invoice reminder call", { time: "08:00" });
  await schedule.createEvent("Invoice review", { date: todayISO(), start: "15:00" });
  await notes!.createNote("Invoice wording", "");
  const gone = await tasks.createTask("Cancel the gym");
  await tasks.deleteTask(gone!);
  return { sent: sent!, done: done! };
}

describe("the menu's search", () => {
  it("draws the kind chips once he has typed, and a picked one narrows the hits where they stand", async () => {
    open("u-search-1");
    await seed();
    const side = await menu();
    expect(side.queryByRole("group", { name: "Kind" }), "no chips before a letter is typed").toBeNull();
    type(side, "invoice");
    await waitFor(() => expect(under("Your Things")).toHaveLength(5), { timeout: 8000 });
    const kinds = within(side.getByRole("group", { name: "Kind" })).getAllByRole("button");
    expect(kinds.map((b) => b.textContent)).toEqual(["All", "Tasks", "Reminders", "Events", "Notes", "People", "Goals", "Projects", "Email", "Bills"]);
    expect(kinds.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false", "false", "false", "false", "false", "false", "false", "false", "false"]);
    // A kind with nothing for these words takes no tap: no chip is a dead end.
    for (const none of ["People", "Goals", "Projects", "Email", "Bills"]) expect(chip(side, none)).toBeDisabled();
    fireEvent.click(chip(side, "Tasks"));
    expect(chip(side, "Tasks")).toHaveAttribute("aria-pressed", "true");
    expect(under("Your Things").sort()).toEqual(["Invoice the printer", "Send the invoice"]);
    fireEvent.click(chip(side, "Reminders"));
    expect(under("Your Things")).toEqual(["Invoice reminder call"]);
    fireEvent.click(chip(side, "Notes"));
    expect(under("Your Things")).toEqual(["Invoice wording"]);
    // The picked chip again is All again.
    fireEvent.click(chip(side, "Notes"));
    expect(under("Your Things")).toHaveLength(5);
    // Still in the menu: nothing was sent to the conversation.
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  }, 40_000);

  it("reads done and deleted out of the words; a Trash hit opens the Trash", async () => {
    open("u-search-2");
    await seed();
    const side = await menu();
    type(side, "done");
    await waitFor(() => expect(under("Done")).toEqual(["Invoice the printer"]), { timeout: 8000 });
    type(side, "invoice today");
    await waitFor(() => expect(under("Today")).toHaveLength(5), { timeout: 8000 });
    type(side, "deleted");
    await waitFor(() => expect(under("In the Trash")).toEqual(["Cancel the gym"]), { timeout: 8000 });
    // What is deleted is found no other way.
    type(side, "cancel the");
    await side.findByText("No Match in Your Things", {}, { timeout: 8000 });
    // With no mail session, a miss says so, on a line that searches it where it is read.
    expect(side.getByText("Mail Not Searched")).toBeInTheDocument();
    type(side, "deleted");
    fireEvent.click(await side.findByText("Cancel the gym", {}, { timeout: 8000 }));
    await screen.findByRole("heading", { level: 1, name: "Trash" }, { timeout: 15000 });
  }, 60_000);

  it("finds a deleted note only on request, then finds the same note in the live list immediately after Restore", async () => {
    open("u-search-restore");
    await waitFor(() => expect(notes).toBeTruthy());
    const id = (await notes!.createNote("Camp Packing List", ""))!;
    await notes!.trashNote(id);
    let side = await menu();
    type(side, "packing");
    await side.findByText("No Match in Your Things", {}, { timeout: 8000 });
    type(side, "deleted packing");
    fireEvent.click(await side.findByText("Camp Packing List", {}, { timeout: 8000 }));
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }, { timeout: 8000 }));
    await screen.findByText("Nothing in the Trash");
    expect((await notes!.listNotes()).map((n) => n.id)).toEqual([id]);
    side = await menu();
    type(side, "deleted packing");
    await side.findByText("No Match in Your Things", {}, { timeout: 8000 });
    type(side, "packing");
    await waitFor(() => expect(under("Your Things")).toEqual(["Camp Packing List"]), { timeout: 8000 });
  }, 40_000);

  it("opens the matching account, receipt, stored attachment and loose file from their search results", async () => {
    open("u-search-finances");
    const today = todayISO();
    const pdf = (name: string) => files!.create({ name, path: "p/" + name, bytes: 42, mime: "application/pdf", scope: "money", addedAt: today });
    const attached = await pdf("Oakleaf.pdf");
    await pdf("Bayberry.pdf");
    await money.create({ name: "Greenleaf Checking", kind: "cash", balance: 100 });
    await ledger.addReceipt({ vendor: "Maple Books", amount: "19.75", transactionDate: today, attachmentFileId: attached }, "manual", today);
    await ledger.addReceipt({ vendor: "Pine Stationery", amount: "12.25", transactionDate: today }, "manual", today);
    async function follow(words: string, title: string) {
      const side = await menu();
      type(side, words);
      fireEvent.click(await side.findByText(title, {}, { timeout: 8000 }));
    }
    await follow("pine", "Pine Stationery");
    expect(await screen.findByLabelText("Vendor", {}, { timeout: 15000 })).toHaveValue("Pine Stationery");
    expect(screen.getByLabelText("Amount")).toHaveValue("12.25");
    fireEvent.click(screen.getByText("Cancel"));
    await follow("greenleaf", "Greenleaf Checking");
    expect(await screen.findByLabelText("Account name")).toHaveValue("Greenleaf Checking");
    fireEvent.click(screen.getByText("Cancel"));
    await follow("oakleaf", "Oakleaf.pdf");
    expect(await screen.findByLabelText("Vendor")).toHaveValue("Maple Books");
    fireEvent.click(screen.getByText("Cancel"));
    await follow("bayberry", "Bayberry.pdf");
    const file = await screen.findByRole("dialog", { name: "Bayberry.pdf" });
    expect(within(file).getByRole("button", { name: "Open" })).toBeEnabled();
    expect((await ledger.listReceipts()).map((r) => r.data.amountCents).sort()).toEqual([1225, 1975]);
  }, 60_000);

  it("opens manual Waiting items from search without a mailbox or a write", async () => {
    const user = "u-search-waiting";
    open(user);
    const waiting = new WaitingService(store!, user);
    const id = await waiting.create({ title: "Revised Estimate", waitingFor: "An estimate", counterpartyDisplay: "Supplier", status: "open", startedAt: new Date().toISOString() });
    const side = await menu();
    type(side, "revised");
    fireEvent.click(await side.findByText("Revised Estimate", {}, { timeout: 8000 }));
    expect(await screen.findByRole("button", { name: "Mark Handled" }, { timeout: 15000 })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Edit" })).toBeEnabled();
    expect(screen.queryByText("Open in Email")).not.toBeInTheDocument();
    expect((await waiting.get(id))?.data.status).toBe("open");
  }, 40_000);

  it("lists every hit in the menu: past the first page, See All opens the rest where they stand", async () => {
    open("u-search-3");
    await waitFor(() => expect(tasks).toBeTruthy(), { timeout: 8000 });
    const many = FIRST_SHOWN + 6;
    for (let i = 1; i <= many; i++) await tasks.createTask(`Crate number ${i}`);
    const side = await menu();
    type(side, "crate");
    // More than the old eight, with no tap.
    await waitFor(() => expect(under("Your Things")).toHaveLength(FIRST_SHOWN), { timeout: 8000 });
    fireEvent.click(side.getByText(`See All ${many}`));
    expect(under("Your Things")).toHaveLength(many);
    expect(side.queryByText(/^See All/)).toBeNull();
    expect(screen.getByRole("dialog"), "the list is not handed to the conversation").toBeInTheDocument();
    // Return lists them all too, and stays in the menu.
    type(side, "crate number");
    await waitFor(() => expect(side.getByText(`See All ${many}`)).toBeInTheDocument(), { timeout: 8000 });
    fireEvent.submit(side.getByRole("search"));
    expect(under("Your Things")).toHaveLength(many);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  }, 60_000);

  it("shows what is recent before a letter is typed, only once he reaches for the box, and a hit he opens is remembered", async () => {
    open("u-search-4");
    const { sent } = await seed();
    let side = await menu();
    expect(side.queryByText("Just Added"), "never a line of the menu's own").toBeNull();
    fireEvent.focus(box(side));
    await waitFor(() => expect(under("Just Added")).toHaveLength(5), { timeout: 8000 });
    expect(under("Just Added")).not.toContain("Cancel the gym");
    expect(side.queryByText("Just Opened"), "a head is drawn only when it has something").toBeNull();
    type(side, "send the");
    fireEvent.click(await side.findByText("Send the invoice", {}, { timeout: 8000 }));
    await waitFor(() => expect(openedLately("u-search-4").map((o) => o.id)).toContain(sent), { timeout: 8000 });
    side = await menu();
    fireEvent.focus(box(side));
    await waitFor(() => expect(under("Just Opened")).toEqual(["Send the invoice"]), { timeout: 8000 });
    expect(openedLately("someone-else")).toEqual([]);
  }, 60_000);

  it("remembers a note opened directly from Notes, without copying its words", async () => {
    const user = "u-search-from-notes";
    open(user);
    const id = await notes!.createNote("Backpack Checklist", "");
    const side = await menu();
    fireEvent.click(side.getByText("Notes"));
    fireEvent.click(await screen.findByText("Backpack Checklist", {}, { timeout: 15000 }));
    await waitFor(() => expect(openedLately(user)).toEqual([{ kind: "note", id, at: expect.any(Number) }]), { timeout: 8000 });
    expect(openedLately("somebody-else")).toEqual([]);
  }, 40_000);

  it("refreshes an open search and recent items when another screen changes a list", async () => {
    const user = "u-search-fresh";
    open(user);
    const id = (await notes!.createNote("Waterproof Jacket", ""))!;
    const side = await menu();
    fireEvent.focus(box(side));
    await waitFor(() => expect(under("Just Added")).toContain("Waterproof Jacket"));
    type(side, "waterproof");
    await waitFor(() => expect(under("Your Things")).toEqual(["Waterproof Jacket"]));
    await act(async () => { await notes!.trashNote(id); notifyFreshLists(ENTITY_NOTE); });
    await side.findByText("No Match in Your Things", {}, { timeout: 8000 });
    type(side, "");
    await waitFor(() => expect(under("Just Added")).not.toContain("Waterproof Jacket"));
    await act(async () => { await notes!.untrashNote(id); notifyFreshLists(ENTITY_NOTE); });
    await waitFor(() => expect(under("Just Added")).toContain("Waterproof Jacket"), { timeout: 8000 });
  }, 40_000);

  it("an account with nothing draws nothing extra when the box is reached for", async () => {
    open("u-search-5");
    const side = await menu();
    fireEvent.focus(box(side));
    await new Promise((r) => setTimeout(r, 300));
    for (const head of ["Just Added", "Just Opened", "Recent Searches"]) expect(side.queryByText(head)).toBeNull();
    expect(document.querySelector('[aria-label="Your Doors"]')).not.toBeNull();
  }, 40_000);
});
