// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { nameSheet, watchSheets } from "./sheetDialog";

afterEach(() => { document.body.innerHTML = ""; });
const sheet = (inner: string) => { const s = document.createElement("div"); s.className = "sheet-scrim"; s.innerHTML = inner; return s; };

describe("a sheet says it is a dialog", () => {
  it("a card with no role becomes a named modal dialog", () => {
    const s = sheet('<div class="card xs"><div class="sheet-handle"></div><div class="opt-title">Arrange Needs You</div><button>Done</button></div>');
    expect(nameSheet(s)).toBe(true);
    const card = s.firstElementChild!;
    expect(card.getAttribute("role")).toBe("dialog");
    expect(card.getAttribute("aria-modal")).toBe("true");
    expect(card.getAttribute("aria-label")).toBe("Arrange Needs You");
  });
  it("a sheet that already says what it is is left as written", () => {
    const s = sheet('<div class="card" role="alertdialog" aria-label="Delete Practice"><div class="opt-title">Delete</div></div>');
    expect(nameSheet(s)).toBe(false);
    expect(s.firstElementChild!.getAttribute("aria-label")).toBe("Delete Practice");
    const inner = sheet('<div class="card"><div role="dialog" aria-label="Inner">x</div></div>');
    expect(nameSheet(inner)).toBe(false);
    expect(inner.firstElementChild!.getAttribute("role")).toBeNull();
  });
  it("a sheet with no title is still a dialog, and is not given a made-up name", () => {
    const s = sheet('<div class="card"><button>Close</button></div>');
    nameSheet(s);
    expect(s.firstElementChild!.getAttribute("role")).toBe("dialog");
    expect(s.firstElementChild!.hasAttribute("aria-label")).toBe(false);
  });
  it("sheets opened later are named as they arrive, wherever they are portalled, until the watch stops", async () => {
    document.body.appendChild(sheet('<div class="card"><div class="sheet-bar-title">Already Open</div></div>'));
    const stop = watchSheets();
    expect(document.querySelector(".card")!.getAttribute("aria-label")).toBe("Already Open");
    const later = sheet('<div class="card"><div class="opt-title">Sort Tasks</div></div>');
    const host = document.createElement("div"); host.appendChild(later);
    document.body.appendChild(host);
    await new Promise((r) => setTimeout(r, 0));
    expect(later.firstElementChild!.getAttribute("role")).toBe("dialog");
    stop();
    const after = sheet('<div class="card"><div class="opt-title">After</div></div>');
    document.body.appendChild(after);
    await new Promise((r) => setTimeout(r, 0));
    expect(after.firstElementChild!.getAttribute("role")).toBeNull();
  });
});
