// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { NotesProvider } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import { ProfileService } from "../profile/ProfileService";
import { forgetAsked } from "./lastPlace";
import { clearOwedThing } from "../push/pingOwed";
import AppShell, { BOOT_LIMIT_MS } from "./AppShell";

const id = "10000000-0000-4000-8000-000000000001";
const previous = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");
const read = vi.hoisted(() => vi.fn());
vi.mock("../data/inboxAccount", () => ({ hasAccount: () => true, inboxAccount: read }));
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.scrollTo ??= () => {};
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  clearOwedThing();
  forgetAsked();
  if (previous) Object.defineProperty(navigator, "serviceWorker", previous);
  else Reflect.deleteProperty(navigator, "serviceWorker");
});

it.each([false, true])("preserves an alert destination through startup (profile stalled %s)", async stalled => {
  if (stalled) vi.spyOn(ProfileService.prototype, "get").mockImplementation(() => new Promise(() => {}));
  const worker = new EventTarget();
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: worker });
  read.mockReset().mockResolvedValue({ ok: true, grant: null, reports: [
    { id, day: "2027-01-01", incident: null, published: true, changes: [], issues: [] },
  ] });
  render(<AppearanceProvider><AuthProvider><NotesProvider userId="boot-alert"><AppShell /></NotesProvider></AuthProvider></AppearanceProvider>);
  act(() => { worker.dispatchEvent(new MessageEvent("message", { data: {
    type: "jarvis:open", url: "/?open=hub&what=digest&id=" + id, at: Date.now(),
  } })); });
  await waitFor(() => expect(document.getElementById("digest-" + id)?.hasAttribute("open")).toBe(true),
    { timeout: BOOT_LIMIT_MS + 8000 });
  expect(read.mock.calls.some(c => c[1] === "ack")).toBe(false);
}, 20_000);
