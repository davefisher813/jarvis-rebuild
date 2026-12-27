import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// A TAP IS ANSWERED THE MOMENT IT LANDS (27 December 2026, haigen-kit.css rule 21).
//
// Dave: "haigens visuals and loading, processing, ect still are subpar." Measured on every page behind the menu at 430: 289 of 575
// things he can tap drew nothing while pressed, and every one was a part of the new look (a line, a door, a name in a sentence, the
// HAiGEN | Room switch, the conversation's own buttons). The old rows and buttons always answered. A tap whose page took a beat looked
// like a tap that missed.
//
// What this file holds is the rule's shape. Whether a control on a real page answers is asked by the walk (tools/route-states.mjs,
// "dead-tap", with its planted case), because only a browser can say what is drawn.

const kit = readFileSync(new URL("../styles/haigen-kit.css", import.meta.url), "utf8");
const at = kit.indexOf("21. A TAP IS ANSWERED");
const rule = kit.slice(at);
const walk = readFileSync(new URL("../../tools/route-states.mjs", import.meta.url), "utf8");

describe("a tap is answered", () => {
  it("is the kit's last word, so nothing after it can take the answer away", () => {
    expect(at).toBeGreaterThan(0);
    expect(kit.slice(at).match(/\n\/\* \d+\. /g) ?? []).toEqual([]);
  });

  it("answers every button, link and named control, not a list of parts", () => {
    expect(rule).toMatch(/:is\(button, summary, a\[href\], \[role="button"\], \[role="link"\], \[role="tab"\]\):not\(/);
    expect(rule).toMatch(/opacity: \.55; transition: opacity 90ms ease-in;/);
  });

  it("leaves a control that is off alone, and the families that draw their own pressed look", () => {
    const not = rule.slice(rule.indexOf(":not("), rule.indexOf("):active"));
    for (const own of [":disabled", '[aria-disabled="true"]', ".row", ".task-row", ".btn", ".chip", ".cb", ".shell-btn", ".side-line", ".back-pill"]) expect(not, own).toContain(own);
  });

  it("answers the one row the walk found silent: a real button that ends a page", () => {
    expect(rule).toMatch(/button\.row-signout:not\(:disabled\):active \{ opacity: \.55; transition: opacity 90ms ease-in; \}/);
  });

  it("never touches the frozen day card", () => {
    expect(rule).toMatch(/\.sched-ticker, \.sched-ticker \*/);
  });

  it("does not call a swipe a press: a line that is moving is not dimmed", () => {
    expect(rule).toMatch(/\[style\*="translateX"\], \[style\*="translateX"\] \*/);
  });

  it("dims only the innermost thing pressed", () => {
    expect(rule).toMatch(/:active:not\(:has\(:is\(button, summary, a, input, select, textarea, label, \[role="button"\], \[role="link"\], \[role="tab"\]\):active\)\)/);
  });

  it("comes in slowly enough that a thumb landing to scroll flashes nothing, and moves nothing", () => {
    // ease-in: a fifth of the way at 40 ms. Nothing here changes a size or a place (the motion law: nothing swells).
    const body = rule.slice(rule.indexOf("{", rule.indexOf("):active")), rule.indexOf("}", rule.indexOf("):active")));
    expect(body).not.toMatch(/scale|transform|translate|width|height|margin|padding/);
  });

  it("switches the phone's own grey flash off only where the app answers", () => {
    expect(rule).toMatch(/:is\(button, summary, a\[href\], \[role="button"\], \[role="link"\], \[role="tab"\]\) \{ -webkit-tap-highlight-color: transparent; \}/);
    expect(kit).not.toMatch(/(^|\n)\s*(html|body|\*)\s*\{[^}]*tap-highlight/);
  });

  it("is asked of the real pages by the walk, which proves it can find one", () => {
    expect(walk).toContain('kind: "dead-tap"');
    expect(walk).toContain("planted-dead");
    expect(walk).toMatch(/pass\.press && !has\("dead-tap"\)/);
    // A check that could not ask says so: the first cut threw on every control and called the page clean.
    expect(walk).toContain("the check could not ask");
  });
});
