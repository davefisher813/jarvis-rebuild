// @vitest-environment jsdom
// A PAGE THAT IS TOLD ITS LIST IS OLD READS THE NEW ONE (27 December 2026, found walking the chat on two screens: a card answered on the computer stood open
// on the phone). The phone answers a list from its own copy and reads the server behind it. When the server's was newer the page was told, and it listed again at
// once, inside the store's three seconds, and got the copy it had just been told was old. Nothing told it a second time.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { InMemoryAdapter, Store, type Item } from "@core";
import { CachedAdapter } from "./CachedAdapter";
import { ALL_LISTS, notifyFreshLists, subscribeFreshLists, tellFresh } from "./store";

const ME = "me";
class Server extends InMemoryAdapter {
  asked = 0;
  override async listForUser(...a: Parameters<InMemoryAdapter["listForUser"]>) { this.asked++; return super.listForUser(...a); }
}
const texts = (items: readonly Item[]) => items.map((i) => (i.data as { text: string }).text);
beforeEach(() => localStorage.clear());
afterEach(() => { vi.restoreAllMocks(); });

function phone(server: Server, tell: (store: () => Store | null) => (t: string) => void) {
  let store: Store | null = null;
  store = new Store(new CachedAdapter(server, tell(() => store)));
  return store;
}

it("the list a page reads the moment it is told is the fresh one", async () => {
  const server = new Server(), store = phone(server, tellFresh), id = await server.create(ME, "chat_message", { text: "Delete This Task?" });
  expect(texts(await store.listForUser(ME, "chat_message"))).toEqual(["Delete This Task?"]);
  // Answered somewhere else.
  await server.apply(ME, id, { text: "Left it alone" });
  const drawn: string[][] = [], off = subscribeFreshLists((t) => { if (t === "chat_message" || t === ALL_LISTS) void store.listForUser(ME, "chat_message").then((l) => drawn.push(texts(l))); });
  store.invalidateAll();
  notifyFreshLists(ALL_LISTS);
  await vi.waitFor(() => expect(drawn.at(-1)).toEqual(["Left it alone"]));
  // It settles: a list that has not changed tells nobody, so there is no page reading for ever.
  const asked = server.asked;
  await new Promise((r) => setTimeout(r, 60));
  expect(server.asked - asked).toBeLessThanOrEqual(1);
  off();
});

it("told the old way, the same page is left with the old list: this is the fault, kept here so it is not put back", async () => {
  const server = new Server(), store = phone(server, () => notifyFreshLists), id = await server.create(ME, "chat_message", { text: "Delete This Task?" });
  await store.listForUser(ME, "chat_message");
  await server.apply(ME, id, { text: "Left it alone" });
  const drawn: string[][] = [], off = subscribeFreshLists((t) => { if (t === "chat_message" || t === ALL_LISTS) void store.listForUser(ME, "chat_message").then((l) => drawn.push(texts(l))); });
  store.invalidateAll();
  notifyFreshLists(ALL_LISTS);
  await new Promise((r) => setTimeout(r, 60));
  expect(drawn.length).toBeGreaterThan(1);
  expect(drawn.at(-1)).toEqual(["Delete This Task?"]);
  off();
});

it("one type's news leaves every other list alone", async () => {
  const server = new Server(), store = phone(server, tellFresh);
  await server.create(ME, "task", { text: "Milk" });
  await store.listForUser(ME, "task"); await store.listForUser(ME, "note");
  const before = server.asked;
  store.invalidateType("note");
  await store.listForUser(ME, "task");
  expect(server.asked).toBe(before);
  await store.listForUser(ME, "note");
  expect(server.asked).toBe(before + 1);
});
