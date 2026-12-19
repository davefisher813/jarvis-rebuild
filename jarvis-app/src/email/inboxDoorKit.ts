import { fireEvent } from "@testing-library/react";

// TESTS ONLY (the remodel's finish, audit item 16): the Email page leads with Needs You and the full inbox is one tap in. The flow
// tests below were written against the inbox; this opens the door the way Dave does, the moment the page draws it, once per mount.
// Call it in a beforeEach; the observer it returns is disconnected by the matching afterEach.
let watcher: MutationObserver | null = null;
export function openInboxOnLoad(): void {
  watcher?.disconnect();
  // Each mount draws its own door, and each is opened once (a test that remounts the page opens it again, as Dave would).
  const seen = new WeakSet<Element>();
  const tryOpen = () => {
    const door = document.querySelector<HTMLElement>(".email-inbox-door .row");
    if (!door || seen.has(door)) return;
    seen.add(door);
    fireEvent.click(door);
  };
  watcher = new MutationObserver(tryOpen);
  watcher.observe(document.body, { childList: true, subtree: true });
}
export function stopInboxWatch(): void { watcher?.disconnect(); watcher = null; }
