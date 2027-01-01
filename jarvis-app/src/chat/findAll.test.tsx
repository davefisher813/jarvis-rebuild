// @vitest-environment jsdom
// 10/10 ITEM 17 (Astra), in the real conversation: "Return the useful answer plus the exact supporting line, date and source ... Open the
// original within two taps. Show unknown or incomplete coverage on missing evidence." The fifty known answers are search/find.test.ts.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, act, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InMemoryAdapter, Store } from "@core";
import { NotesProvider, useChat, usePeople, useTasks, useSchedule, useNotes } from "../data/NotesProvider";
import ChatFlow from "./ChatFlow";
import { searchMail } from "./searchMail";
import { powerKey } from "./power";
import { writeMirror } from "../data/SettingsService";
import { addDays, todayISO } from "../schedule/calendar";
import { shortDate } from "../shared/dateFormat";
import type { AIService } from "../ai/AIService";

const scrolled = vi.fn();
Element.prototype.scrollIntoView = function (this: Element) { scrolled(this.getAttribute("data-mid")); };
const ai = vi.hoisted(() => ({ available: false, complete: vi.fn(), completeTurn: vi.fn() }));
vi.mock("../ai/useAI", () => ({ useAI: () => ai as unknown as AIService }));
vi.mock("../shared/toast", () => ({ showToast: () => {} }));
const db = vi.hoisted(() => ({ client: null as object | null }));
vi.mock("../auth/supabaseClient", async (real) => ({ ...(await real<object>()), get supabase() { return db.client; } }));
vi.mock("../data/realtimeSync", async (real) => ({ ...(await real<object>()), wireRealtime: () => () => {} }));
const mail = vi.hoisted(() => ({ accounts: vi.fn(), search: vi.fn(), inbox: vi.fn() }));
vi.mock("../email/emailClient", async (real) => ({ ...(await real<object>()), listAccounts: mail.accounts, searchCached: mail.search, inboxPage: mail.inbox }));
vi.mock("../hub/hubClient", async (real) => ({ ...(await real<object>()), continuityOverview: async () => ({ ok: true, value: { items: [], holds: [], rulings: [] } }),
  agentHub: async () => ({ ok: true, value: { agents: [], room: [] } }), roomLadder: async () => ({ ok: true, value: { messages: [] } }), roomState: async () => ({ ok: true, value: { seats: [], flags: [] } }) }));

const TODAY = todayISO();
let tasks: ReturnType<typeof useTasks> | null = null, people: ReturnType<typeof usePeople> | null = null, chat: ReturnType<typeof useChat> | null = null;
let sched: ReturnType<typeof useSchedule> | null = null, notes: ReturnType<typeof useNotes> | null = null;
function Grab() { tasks = useTasks(); people = usePeople(); chat = useChat(); sched = useSchedule(); notes = useNotes(); return null; }
const goTo = vi.fn();
let n = 0;
const open = async () => {
  const user = "find-" + ++n;
  writeMirror(powerKey(user), { value: { eventAdd: "free", eventMove: "free" }, updatedAt: 0 });
  render(<NotesProvider userId={user} store={new Store(new InMemoryAdapter())}><Grab /><ChatFlow onOpen={goTo} /></NotesProvider>);
  await waitFor(() => expect(chat).not.toBeNull());
};
const type = async (text: string) => {
  fireEvent.change(await screen.findByPlaceholderText("Ask, Tell or Paste"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
const rows = () => [...([...document.querySelectorAll(".hg-found")].at(-1)?.querySelectorAll("button.row") ?? [])] as HTMLElement[];
const row = (id: string, o: Partial<{ subject: string; from_name: string; from_address: string; snippet: string; internal_date: string }>) => ({ id, account_id: "a", account: "me@x.example", provider_id: id, thread_id: "th-" + id,
  internal_date: "2026-03-03T09:00:00Z", from_address: "kim@lee.example", from_name: "Kim Lee", subject: "Invoice 2231", snippet: "Attached is the invoice for March", has_body: true, attachment_metadata: [], provider_labels: [], source_hash: "", read: true, ...o });

beforeEach(() => { cleanup(); tasks = null; chat = null; ai.available = false; ai.complete.mockReset(); goTo.mockReset(); scrolled.mockReset(); localStorage.clear(); db.client = null;
  mail.inbox.mockReset().mockResolvedValue({ ok: true, value: { rows: [], page: 100, cached_total: 0 } });
  mail.accounts.mockReset().mockResolvedValue({ ok: true, value: [] }); mail.search.mockReset().mockResolvedValue({ ok: true, value: { rows: [], coverage: "cached", q: "", window: 0 } }); });

describe("one search, in the conversation", () => {
  it("finds all events in the named month, including both on the same day", async () => {
    await open();
    await sched!.createEvent("Dinner with Marco", { date: "2026-12-27", start: "19:00" });
    await sched!.createEvent("Team Practice", { date: "2026-12-28", start: "17:00" });
    await sched!.createEvent("Session with Kim", { date: "2026-12-27", start: "10:00" });
    await notes!.createNote("December Plans", "");
    await type("search events December 2026");
    await screen.findByText("3 Found", {}, { timeout: 5000 });
    const hits = rows();
    expect(hits).toHaveLength(3);
    expect(hits[0]).toHaveTextContent("Team Practice");
    // Equal-day records use saved timestamps, which can tie on a fast test machine.
    for (const title of ["Dinner with Marco", "Session with Kim"]) {
      const hit = hits.slice(1).find((el) => within(el).queryByText(title));
      expect(hit).toHaveTextContent(shortDate("2026-12-27"));
    }
    expect(ai.complete).not.toHaveBeenCalled();
  });

  it("searches deleted notes only on request and links the original id to Trash without writing", async () => {
    await open();
    const id = (await notes!.createNote("Packing List", ""))!;
    await notes!.trashNote(id);
    await notes!.createNote("Packing Ideas", "");
    await type("search deleted notes");
    await screen.findByText("1 Found", {}, { timeout: 5000 });
    const [hit] = rows();
    expect(hit).toHaveTextContent("Packing List");
    expect(hit).toHaveTextContent(shortDate(TODAY));
    fireEvent.click(hit!);
    expect(goTo).toHaveBeenCalledWith("trash", id);
    expect((await notes!.listNotes()).map((r) => r.id)).not.toContain(id);
    expect(mail.search).not.toHaveBeenCalled();
    expect(ai.complete).not.toHaveBeenCalled();
  });

  it("filters by the day of completion even when the due date differs", async () => {
    await open();
    const id = (await tasks!.createTask("Check the meter", { due: addDays(TODAY, -7) }))!;
    await tasks!.toggleDone(id);
    await tasks!.createTask("Check the meter again");
    await type("search done meter");
    await screen.findByText("1 Found", {}, { timeout: 5000 });
    expect(rows()[0]).toHaveTextContent("Check the meter");
    expect(rows()[0]).toHaveTextContent("Done");
    expect((await tasks!.listTasks()).filter((r) => r.data.done).map((r) => r.id)).toEqual([id]);
  });

  it("the hit, the exact line that matched with its field, and its day; the record opens in one tap and its page in two", async () => {
    await open();
    const day = addDays(TODAY, 3);
    const id = (await sched!.createEvent("Dinner with Marco", { date: day, start: "19:00", location: "Lupa on Third" }))!;
    await type("search lupa");
    expect(await screen.findByText("1 Found")).toBeInTheDocument();
    const [hit] = rows();
    expect(within(hit!).getByText("Dinner with Marco")).toBeInTheDocument();
    expect(within(hit!).getByText("Location: Lupa on Third")).toBeInTheDocument();
    expect(within(hit!).getByText(shortDate(day))).toBeInTheDocument();
    // One tap: the event, read in its sheet. Two: its own page.
    fireEvent.click(hit!);
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getAllByText(/Dinner with Marco/i).length).toBeGreaterThan(0);
    fireEvent.click(within(sheet).getByRole("button", { name: /^Edit/ }));
    expect(goTo).toHaveBeenCalledWith("event", id);
    expect(ai.complete).not.toHaveBeenCalled();
  });

  it("searches the saved Inbox by local day without keywords and states the coverage", async () => {
    db.client = {};
    const yesterday = addDays(TODAY, -1);
    const before = new Date(TODAY + "T00:00:00").toISOString();
    const last = new Date(yesterday + "T23:58:00").toISOString();
    mail.accounts.mockResolvedValue({ ok: true, value: [{ id: "a", state: "connected", last_sync_at: TODAY + "T12:00:00Z" }] });
    mail.inbox.mockResolvedValue({ ok: true, value: { rows: [
      row("later", { subject: "Newer message", internal_date: before }),
      row("match", { subject: "Late delivery", internal_date: last }),
      row("early", { subject: "Older message", internal_date: new Date(addDays(yesterday, -1) + "T15:00:00").toISOString() }),
    ] } });
    await open();
    await type("search email yesterday");
    await screen.findByText("1 Found · Saved Inbox Only", {}, { timeout: 5000 });
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent("Late delivery");
    expect(rows()[0]).toHaveTextContent(shortDate(yesterday));
    expect(mail.inbox).toHaveBeenCalledWith(db.client, expect.objectContaining({ before: { internal_date: before, provider_id: "" } }));
    expect(mail.search).not.toHaveBeenCalled();
    expect(ai.complete).not.toHaveBeenCalled();
  });

  it("follows saved Inbox cursors and reports partial coverage if the next page fails or repeats", async () => {
    const when = new Date(TODAY + "T11:30:00").toISOString();
    const batch = Array.from({ length: 100 }, (_, i) => row("mail-" + (500 - i), { internal_date: when }));
    const client = { rpc: vi.fn() };
    mail.accounts.mockResolvedValue({ ok: true, value: [{ id: "a", state: "connected", last_sync_at: when }] });
    const read = () => searchMail(client, "", 4000, [{ from: TODAY, to: TODAY }]);
    const page = { ok: true, value: { rows: batch } };
    mail.inbox.mockResolvedValueOnce(page).mockResolvedValueOnce({ ok: true, value: { rows: [row("older", { internal_date: when })] } });
    const all = await read();
    expect(all.rows).toHaveLength(101);
    expect(all.partial).toBeUndefined();
    expect(mail.inbox).toHaveBeenLastCalledWith(client, { before: { internal_date: when, provider_id: batch[99]!.provider_id }, limit: 100 });
    mail.inbox.mockResolvedValueOnce(page).mockResolvedValueOnce({ ok: false });
    expect(await read()).toMatchObject({ partial: true, searched: true, inboxOnly: true });
    mail.inbox.mockResolvedValue(page);
    const repeated = await read();
    expect(repeated.rows).toHaveLength(100);
    expect(repeated.partial).toBe(true);
    expect(mail.inbox).toHaveBeenCalledTimes(6);
  });

  it("selects a message in the requested week before grouping mail by thread", async () => {
    db.client = {};
    mail.accounts.mockResolvedValue({ ok: true, value: [{ id: "a", state: "connected", last_sync_at: TODAY + "T12:00:00Z" }] });
    const sent = (day: string) => new Date(day + "T12:00:00").toISOString();
    mail.search.mockResolvedValue({ ok: true, value: { rows: [
      { ...row("now", { subject: "Invoice update", internal_date: sent(TODAY) }), thread_id: "billing" },
      { ...row("then", { subject: "Invoice original", internal_date: sent(addDays(TODAY, -7)) }), thread_id: "billing" },
    ] } });
    await open();
    await type("search invoice last week");
    await screen.findByText("1 Found", {}, { timeout: 5000 });
    expect(rows()[0]).toHaveTextContent("Invoice original");
    expect(mail.search).toHaveBeenCalledWith(db.client, "invoice", null, expect.any(Function));
  });

  it("his mail is asked where it lives, and a message found opens its thread", async () => {
    db.client = {};
    mail.accounts.mockResolvedValue({ ok: true, value: [{ id: "a", address: "me@x.example", state: "connected", last_sync_at: new Date().toISOString() }] });
    mail.search.mockResolvedValue({ ok: true, value: { rows: [row("m1", {})], coverage: "cached", q: "invoice", window: 90 } });
    await open();
    await type("search invoice");
    expect(await screen.findByText("1 Found")).toBeInTheDocument();
    expect(mail.search.mock.calls[0]![1]).toBe("invoice");
    const [hit] = rows();
    expect(within(hit!).getByText("Invoice 2231")).toBeInTheDocument();
    expect(within(hit!).getByText("Email: Attached is the invoice for March")).toBeInTheDocument();
    expect(within(hit!).getByText("Mar 3")).toBeInTheDocument();
    fireEvent.click(hit!);
    expect(goTo).toHaveBeenCalledWith("thread", "th-m1");
  });

  it("a name two contacts fit: asked which, nothing of either shown, and no mail joined to it", async () => {
    db.client = {};
    mail.accounts.mockResolvedValue({ ok: true, value: [{ id: "a", address: "me@x.example", state: "connected", last_sync_at: new Date().toISOString() }] });
    mail.search.mockResolvedValue({ ok: true, value: { rows: [row("m1", {})], coverage: "cached", q: "", window: 90 } });
    await open();
    const lee = (await people!.create({ name: "Kim Lee", group: "contacts" } as never))!, park = (await people!.create({ name: "Kim Park", group: "contacts" } as never))!;
    await tasks!.createTask("Send contract", { personId: lee });
    await tasks!.createTask("Send contract", { personId: park });
    await type("search kim contract");
    // Asked with two taps, not with homework ("When it needs a call from him, it offers tappable choices").
    expect(await screen.findByRole("group", { name: "Choice" })).toHaveTextContent("Which One?");
    expect(rows()).toEqual([]);
    // The one he taps is hers alone.
    fireEvent.click(screen.getByRole("button", { name: "Kim Park" }));
    expect(await screen.findByText("1 Found")).toBeInTheDocument();
    // A hit found by its own name, with no day, has nothing more to say: it is drawn as the one record with its door.
    fireEvent.click(await screen.findByRole("button", { name: "Open Task" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getAllByText(/Send contract/i).length).toBeGreaterThan(0);
    // Hers, not the other Kim's.
    expect(within(sheet).getAllByText(/Kim Park/).length).toBeGreaterThan(0);
    expect(within(sheet).queryByText(/Kim Lee/)).toBeNull();
  });

  it("nothing found says what was not covered, and a found answer says only what makes it incomplete", async () => {
    // Signed out or offline: mail could not be asked.
    await open();
    await type("search zzzz");
    expect(await screen.findByText('Nothing Matching "Zzzz" · Mail Not Searched')).toBeInTheDocument();
    cleanup();

    // Signed in with no mailbox.
    db.client = {};
    await open();
    await tasks!.createTask("Renew passport", {});
    await type("search zzzz");
    expect(await screen.findByText(/^Nothing Matching "Zzzz" · Mail Not Connected$/)).toBeInTheDocument();
    await type("search passport");
    expect(await screen.findByText("1 Found")).toBeInTheDocument();
    cleanup();

    // A mailbox last read two days ago, and one that needs signing in again.
    const old = addDays(TODAY, -2);
    mail.accounts.mockResolvedValue({ ok: true, value: [{ id: "a", address: "me@x.example", state: "connected", last_sync_at: old + "T08:00:00Z" }, { id: "b", address: "w@x.example", state: "reauth", last_sync_at: null }] });
    await open();
    await tasks!.createTask("Renew passport", {});
    await type("search passport");
    expect(await screen.findByText(`1 Found · 1 Mailbox Not Connected · Mail Read to ${shortDate(old)}`)).toBeInTheDocument();
    cleanup();

    // Mail that does not answer inside its limit is said as not searched; the rest of the answer still comes.
    mail.accounts.mockResolvedValue({ ok: true, value: [{ id: "a", address: "me@x.example", state: "connected", last_sync_at: new Date().toISOString() }] });
    mail.search.mockResolvedValue({ ok: false, error: { code: "X", message: "down" } });
    await open();
    await tasks!.createTask("Renew passport", {});
    await type("search passport");
    expect(await screen.findByText("1 Found · Mail Not Searched")).toBeInTheDocument();
  });

  it("what he saved a moment ago is found: the conversation reads fresh, never from a held copy", async () => {
    await open();
    await tasks!.createTask("Renew passport", {});
    await type("search passport");
    expect(await screen.findByText("1 Found")).toBeInTheDocument();
    await tasks!.createTask("Passport photos", {});
    await type("search passport");
    expect(await screen.findByText("2 Found")).toBeInTheDocument();
  });

  it("a list that could not be read is named, never taken for empty", async () => {
    await open();
    await tasks!.createTask("Renew passport", {});
    vi.spyOn(notes!, "listNotes").mockRejectedValue(new Error("offline"));
    await type("search passport");
    expect(await screen.findByText("1 Found · Couldn’t Read Notes")).toBeInTheDocument();
  });

  it("a line he said earlier here is found, and a tap brings it back into view", async () => {
    await open();
    await chat!.appendSaved({ role: "user", text: "The alarm code is 9921" }, "said-1");
    await chat!.appendSaved({ role: "jarvis", text: "Saved for later", provenance: { kind: "records" } }, "ans-1");
    await type("search alarm code");
    expect(await screen.findByText("1 Found")).toBeInTheDocument();
    const [hit] = rows();
    expect(within(hit!).getByText("The alarm code is 9921")).toBeInTheDocument();
    scrolled.mockReset();
    fireEvent.click(hit!);
    expect(scrolled).toHaveBeenCalledWith("said-1");
    expect(goTo).not.toHaveBeenCalled();
  });
});
