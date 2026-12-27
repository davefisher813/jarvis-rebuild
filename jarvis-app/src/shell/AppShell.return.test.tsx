// @vitest-environment jsdom
//
// A RETURN IS NOT A FRESH OPEN (line 25 of Dave's list of 26 December 2026, "Reopen where you left off"; shell/lastPlace.ts). His redesign
// stands, and the first test here holds it: a fresh open is the conversation. But a page iOS threw away while he was in another app loads
// from nothing when he comes back, so a load that finds the place he left inside thirty minutes walks him back into it: the page, the
// record's own page, how far down he was, the lit line and the one Back, as if he had walked there. These run the real shell on a wide
// screen, where the menu stands beside the page and says where he is. The clock is the real one moved forward by hand, never a date.
// jsdom has no layout and iOS is not here: that a thrown-away page comes back so on his iPhone is not proven by this file.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { Store, InMemoryAdapter } from "@core";
import { NotesProvider } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import { ProfileService } from "../profile/ProfileService";
import { PeopleService } from "../people/PeopleService";
import { ProjectsService } from "../projects/ProjectsService";
import AppShell, { BOOT_LIMIT_MS } from "./AppShell";
import { RECORD_CHECK_MS, RETURN_WINDOW_MS, destinationAsked, forgetAsked, keepPlace, returnPlace } from "./lastPlace";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
/** Every place the shell's one scroller was sent to. */
let sent: number[] = [];
(Element.prototype as unknown as { scrollTo: (o?: { top?: number }) => void }).scrollTo = function (this: Element, o) { if (this.classList.contains("app-scroll") && typeof o?.top === "number") sent.push(o.top); };
const was = window.matchMedia;
beforeAll(() => { window.matchMedia = ((q: string) => ({ matches: /min-width: ?768/.test(q), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false, onchange: null })) as never; });
afterAll(() => { window.matchMedia = was; });
// Every fold of the menu stands open, as if he left it so.
beforeEach(() => { sent = []; localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ doors: ["hub", "myday", "wellness", "yourlife", "memory", "about", "knows"] })); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); forgetAsked(); document.getElementById("splash")?.remove(); });

const MIN = 60_000;
const KEY = (user: string) => "jarvis.place.last.v1:" + user;
const mount = (user: string, store?: Store) => render(<AppearanceProvider><AuthProvider><NotesProvider userId={user} {...(store ? { store } : {})}><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
const line = (label: string) => [...document.querySelectorAll<HTMLElement>(".side-line")].find((l) => l.querySelector(".side-words")?.textContent === label);
const lit = () => [...document.querySelectorAll(".side-line[aria-current=page] .side-words")].map((n) => n.textContent);
const page = () => [...document.querySelectorAll<HTMLElement>(".app-shell *")].filter((n) => !n.children.length && !n.closest(".side, .side-line, nav[aria-label='Menu']")).map((n) => n.textContent?.trim() ?? "");
const back = () => [...document.querySelectorAll<HTMLElement>(".shell-back button")].pop();
const backs = () => [...document.querySelectorAll<HTMLElement>(".shell-back button")].map((b) => b.textContent);
const box = () => document.querySelector("textarea");
/** The shell is up and the menu has read its lines. */
const up = () => waitFor(() => expect(line("Schedule"), "the shell is up").toBeTruthy(), { timeout: 10_000 });
/** The conversation, and nothing else: the box is on the page and no line of the menu is lit. */
const onConversation = async () => { await up(); await waitFor(() => { expect(box(), "the box he types in").toBeTruthy(); expect(lit()).toEqual([]); }, { timeout: 10_000 }); };
/** Time passes while he is in another app: the real clock, moved on. */
const later = (ms: number) => { const real = Date.now.bind(Date); vi.spyOn(Date, "now").mockImplementation(() => real() + ms); };
const never = <T,>() => new Promise<T>(() => { /* the server never answers */ });

describe("a fresh open", () => {
  it("lands on the conversation, and keeps no place to come back to", async () => {
    mount("u-fresh");
    await onConversation();
    expect(localStorage.getItem(KEY("u-fresh"))).toBeNull();
    expect(sent.filter((t) => t > 0), "and it is sent nowhere down a page").toEqual([]);
  }, 30_000);
});

describe("a return", () => {
  it("inside thirty minutes puts him back on the page he left, as far down as he was, and Back is the conversation", async () => {
    mount("u-back");
    await up();
    fireEvent.click(line("Schedule")!);
    await waitFor(() => expect(lit()).toEqual(["Schedule"]), { timeout: 10_000 });
    expect(returnPlace("u-back")?.place, "written when the place changed").toEqual({ at: "place", key: "schedule" });
    // He reads down the page. Nothing is written as he scrolls; it is written when the page is hidden.
    const scroller = document.querySelector<HTMLElement>(".app-scroll")!;
    scroller.scrollTop = 340;
    fireEvent.scroll(scroller);
    expect(returnPlace("u-back")?.scroll, "not from a scroll").toBe(0);
    window.dispatchEvent(new Event("pagehide"));
    expect(returnPlace("u-back")?.scroll, "on hide").toBe(340);
    // iOS throws the page away. Ten minutes on he is back, and the app loads from nothing.
    cleanup();
    later(10 * MIN);
    sent = [];
    mount("u-back");
    await waitFor(() => {
      expect(lit(), "the menu lights the page he is back on").toEqual(["Schedule"]);
      expect(page().some((t) => /^Schedule$/.test(t)), "and it is that page").toBe(true);
    }, { timeout: 10_000 });
    expect(sent, "as far down as he was").toContain(340);
    await waitFor(() => expect(back()?.textContent, "the one Back says where it leads").toBe("Conversation"), { timeout: 10_000 });
    fireEvent.click(back()!);
    await onConversation();
    expect(localStorage.getItem(KEY("u-back")), "he left on the conversation: the next open is a fresh one").toBeNull();
  }, 60_000);

  it("past thirty minutes is a fresh open: the conversation", async () => {
    keepPlace("u-long", { at: "place", key: "schedule" }, null, 200);
    later(RETURN_WINDOW_MS + MIN);
    mount("u-long");
    await onConversation();
    expect(sent.filter((t) => t > 0)).toEqual([]);
  }, 30_000);

  it("never uses a place another account left on this phone", async () => {
    keepPlace("u-other", { at: "place", key: "money" }, null, 90);
    mount("u-me");
    await onConversation();
    expect(returnPlace("u-other")?.place, "and theirs is still theirs").toEqual({ at: "place", key: "money" });
  }, 30_000);

  it("to a page inside another opens that page, lights its line, and goes back to the conversation", async () => {
    keepPlace("u-inside", { at: "brain", key: "decisions" }, null, 0);
    mount("u-inside");
    await waitFor(() => { expect(lit()).toEqual(["Decisions"]); expect(page().some((t) => /^Decisions$/.test(t))).toBe(true); }, { timeout: 10_000 });
    expect(back()?.textContent).toBe("Conversation");
    fireEvent.click(back()!);
    await onConversation();
  }, 30_000);

  it("to a settings page opens that page", async () => {
    keepPlace("u-set", { at: "setting", route: "voice" }, null, 0);
    mount("u-set");
    await waitFor(() => expect(page().some((t) => /^Voice and Speaking$/.test(t)), page().filter(Boolean).slice(0, 10).join(" | ")).toBe(true), { timeout: 10_000 });
    await waitFor(() => expect(returnPlace("u-set")?.place, "and the page says which one it is, for the next return").toEqual({ at: "setting", route: "voice" }), { timeout: 10_000 });
  }, 30_000);

  it("to a record's own page opens that record, and a record that is gone falls back to the conversation with nothing said", async () => {
    const store = new Store(new InMemoryAdapter());
    const id = await new PeopleService(store, "u-rec").create({ name: "Marco Returnprobe" } as never);
    keepPlace("u-rec", { at: "brain", key: "contacts" }, { kind: "person", id: id! }, 0);
    mount("u-rec", store);
    await waitFor(() => { expect(lit()).toEqual(["Contacts"]); expect(page().some((t) => /Marco Returnprobe/.test(t)), "his page").toBe(true); }, { timeout: 10_000 });
    await waitFor(() => expect(returnPlace("u-rec")?.record, "the page says which record it is").toEqual({ kind: "person", id }), { timeout: 10_000 });
    // His page's own back leads to its list, and the list's to the conversation: what walking there from the menu makes.
    await waitFor(() => expect(backs()).toContain("Contacts"), { timeout: 10_000 });
    fireEvent.click([...document.querySelectorAll<HTMLElement>(".shell-back .nav-back")].find((b) => b.textContent === "Contacts")!);
    await waitFor(() => { expect([...document.querySelectorAll(".shell-back .nav-back")].map((b) => b.textContent)).toEqual(["Conversation"]); expect(returnPlace("u-rec")?.record, "the list is no record").toBeUndefined(); }, { timeout: 10_000 });
    fireEvent.click(back()!);
    await onConversation();
    cleanup();
    // The same phone, and the person has been deleted since.
    keepPlace("u-rec", { at: "brain", key: "contacts" }, { kind: "person", id: "deleted-since" }, 120);
    mount("u-rec", store);
    await onConversation();
    expect(document.querySelector(".toast, [role=alert]"), "silently").toBeNull();
  }, 60_000);

  it("to a project's page opens it over its list, and its back is the list", async () => {
    const store = new Store(new InMemoryAdapter());
    const id = await new ProjectsService(store, "u-proj").create({ title: "Returnprobe Project", status: "active", category: "" } as never);
    keepPlace("u-proj", { at: "list", key: "projects" }, { kind: "project", id: id! }, 0);
    mount("u-proj", store);
    await waitFor(() => { expect(lit()).toEqual(["Projects"]); expect(returnPlace("u-proj")?.record, "its page is open and says so").toEqual({ kind: "project", id }); }, { timeout: 10_000 });
    expect(page().some((t) => /Returnprobe Project/.test(t))).toBe(true);
    await waitFor(() => expect(backs()).toContain("Projects"), { timeout: 10_000 });
    fireEvent.click([...document.querySelectorAll<HTMLElement>(".shell-back .nav-back")].find((b) => b.textContent === "Projects")!);
    await waitFor(() => expect(returnPlace("u-proj"), "the list, and no record").toMatchObject({ place: { at: "list", key: "projects" } }), { timeout: 10_000 });
    await waitFor(() => expect(returnPlace("u-proj")?.record).toBeUndefined(), { timeout: 10_000 });
  }, 60_000);

  it("to the Room, or to a separate chat, opens that conversation", async () => {
    keepPlace("u-room", { at: "room" }, null, 500);
    mount("u-room");
    await waitFor(() => expect(lit()).toEqual(["The Room"]), { timeout: 10_000 });
    expect(sent.filter((t) => t > 0), "a conversation stands on its newest line by its own rule").toEqual([]);
    cleanup();
    keepPlace("u-chat", { at: "chat", id: "chat-returnprobe" }, null, 0);
    mount("u-chat");
    await waitFor(() => { expect(box()).toBeTruthy(); expect(back()?.textContent, "a separate chat has the way back to the main one").toBe("Conversation"); }, { timeout: 10_000 });
    expect(returnPlace("u-chat")?.place).toEqual({ at: "chat", id: "chat-returnprobe" });
  }, 60_000);

  it("to a record the phone cannot ask after in a moment opens the place it was in, without it", async () => {
    const store = new Store(new InMemoryAdapter());
    const id = (await new PeopleService(store, "u-slow").create({ name: "Slow Returnprobe" } as never))!;
    const read = store.read.bind(store);
    vi.spyOn(store, "read").mockImplementation((owner, rid) => (rid === id ? never() : read(owner, rid)));
    keepPlace("u-slow", { at: "brain", key: "contacts" }, { kind: "person", id }, 0);
    const t0 = Date.now();
    mount("u-slow", store);
    await waitFor(() => expect(lit()).toEqual(["Contacts"]), { timeout: RECORD_CHECK_MS + 8000 });
    expect(Date.now() - t0, "the record was asked after for a moment, not waited on").toBeLessThan(BOOT_LIMIT_MS + 6000);
  }, 30_000);

  it("stands down for an explicit destination: a link or a tap that named where to go", async () => {
    keepPlace("u-link", { at: "place", key: "schedule" }, null, 200);
    destinationAsked();
    mount("u-link");
    await onConversation();
    expect(sent.filter((t) => t > 0)).toEqual([]);
  }, 30_000);

  it("still opens when the server does not answer, on the place the phone holds, and the launch screen lifts", async () => {
    vi.spyOn(ProfileService.prototype, "get").mockImplementation(() => never());
    const splash = document.createElement("div");
    splash.id = "splash";
    document.body.appendChild(splash);
    keepPlace("u-silent-return", { at: "place", key: "schedule" }, null, 0);
    const t0 = Date.now();
    mount("u-silent-return");
    await waitFor(() => expect(lit()).toEqual(["Schedule"]), { timeout: BOOT_LIMIT_MS + 6000 });
    expect(Date.now() - t0, "inside the ten seconds the launch screen stands for").toBeLessThan(BOOT_LIMIT_MS + 6000);
    await waitFor(() => expect(document.getElementById("splash")?.style.opacity ?? "0", "the launch screen has lifted").toBe("0"), { timeout: 6000 });
  }, 30_000);
});
