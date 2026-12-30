// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { applyFold, bodyOf, foldSays, headsOf, nameOf } from "./oneOpen";

// FULL DAY OPENS ONE SECTION AT A TIME (26 December 2026). The fold is done on the page's own lines: a head, and what follows it up to the
// next head. Nothing is taken off the page, so a row keeps its check, its swipe and its place.

const page = () => {
  const root = document.createElement("div");
  root.className = "screen";
  root.innerHTML = `
    <div class="sh2"><span class="t">First Up</span><button class="see-all">See All</button></div>
    <div class="pad-x" id="a"></div>
    <div id="wrap"><div class="sh2" data-say="Two were missed." data-mark="2 Missed"><span class="t">Reminders</span></div><div id="b"></div></div>
    <div class="sh2"><span class="t">Tomorrow</span></div>
    <div id="c"><div class="card"><div class="sh2"><span class="t">Inside a Card</span></div></div></div>
    <div data-page-foot="" id="last"></div>
    <div class="screen-foot" id="foot"></div>`;
  document.body.replaceChildren(root);
  return root;
};
const folded = (id: string) => document.getElementById(id)!.closest("[data-folded]") !== null;

describe("the fold", () => {
  it("takes the page's own heads in order, and never a head inside a card", () => {
    const root = page();
    expect(headsOf(root).map(nameOf)).toEqual(["First Up", "Reminders", "Tomorrow"]);
  });

  it("a head's section is what follows it up to the next head, however it is nested, and never the page's foot", () => {
    const root = page();
    const [first, reminders, tomorrow] = headsOf(root);
    expect(bodyOf(first!, root).map((e) => e.id)).toEqual(["a"]);
    expect(bodyOf(reminders!, root).map((e) => e.id)).toEqual(["b"]);
    expect(bodyOf(tomorrow!, root).map((e) => e.id)).toEqual(["c"]);
  });

  it("an untouched page stands with its first section open and the rest shut", () => {
    const root = page();
    expect(applyFold(root, undefined)).toEqual(["First Up", "Reminders", "Tomorrow"]);
    expect(headsOf(root).map((h) => h.getAttribute("data-fold"))).toEqual(["open", "shut", "shut"]);
    expect([folded("a"), folded("b"), folded("c"), folded("foot")]).toEqual([false, true, true, false]);
  });

  it("opening one shuts the one that was open, and a second tap shuts them all", () => {
    const root = page();
    applyFold(root, "Reminders");
    expect([folded("a"), folded("b"), folded("c")]).toEqual([true, false, true]);
    applyFold(root, null);
    expect([folded("a"), folded("b"), folded("c")]).toEqual([true, true, true]);
    expect(headsOf(root).every((h) => h.getAttribute("data-fold") === "shut")).toBe(true);
    // The page's own last line ("Add a Task") is no part of the last section: it stands whatever is shut.
    expect(folded("last")).toBe(false);
  });

  it("the name is the control: a button that says whether its section is open, and a shut one carries its sentence", () => {
    const root = page();
    applyFold(root, undefined);
    const names = headsOf(root).map((h) => h.querySelector(".t")!);
    expect(names.map((n) => [n.getAttribute("role"), n.getAttribute("tabindex"), n.getAttribute("aria-expanded")])).toEqual([["button", "0", "true"], ["button", "0", "false"], ["button", "0", "false"]]);
    expect(names[1]!.getAttribute("data-say")).toBe("Two were missed.");
    // An open section shows its lines, so its head says nothing under its name.
    applyFold(root, "Reminders");
    expect(names[1]!.getAttribute("data-say")).toBeNull();
  });

  it("a page with one section has nothing to choose between and is left as it was", () => {
    const root = document.createElement("div");
    root.innerHTML = `<div class="sh2"><span class="t">Only</span></div><div id="x"></div>`;
    document.body.replaceChildren(root);
    applyFold(root, undefined);
    expect(root.querySelector("[data-fold], [data-folded], [role]")).toBeNull();
  });

  it("a head with nothing true to say carries no sentence and no number", () => {
    expect(foldSays(null)).toEqual({});
    expect(foldSays("Two were missed.", "2 Missed", "late")).toEqual({ "data-say": "Two were missed.", "data-mark": "2 Missed", "data-tone": "late" });
    expect(foldSays("Nothing else is on tonight.", 0)).toEqual({ "data-say": "Nothing else is on tonight." });
  });
});
