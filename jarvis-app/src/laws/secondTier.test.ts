import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// THE SECOND TIER (26 December 2026). The team's hierarchy sweep named these pages after the first six and drew nothing for them
// (docs/catalog/hierarchy-sweep-2026-12-26/README.md, "Broken, in the next tier"). Dave the same day: "Build fucking everything. I told you
// guys if anything I'll tell you later if I want something changed or removed". Each test here holds one finding's answer, in the finding's words.

const src = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");
const kit = src("styles/haigen-kit.css");

describe("the second tier of the hierarchy sweep", () => {
  it("Project: \"Details stand above Tasks. Active is said twice.\"", () => {
    const page = src("projects/ProjectDetailPage.tsx");
    expect(page.indexOf('<span className="t">Tasks</span>')).toBeGreaterThan(-1);
    expect(page.indexOf('<span className="t">Details</span>')).toBeGreaterThan(page.indexOf('<span className="t">Linked Conversations</span>'));
    expect(page.indexOf('<span className="t">Details</span>')).toBeLessThan(page.indexOf("FINISHING IT, WHERE IT LIVES"));
    expect(page).not.toContain('<div className="conn-name">Status</div>');
  });

  it("Goal: \"Mark Achieved and Drop This Goal weigh the same.\" The second button is words only", () => {
    const page = src("bigger/GoalDetailPage.tsx");
    expect(page).toContain('className="btn btn-tertiary btn-block" onClick={() => { setDropWhy(""); setDropOpen(true); }}>Drop This Goal<');
    expect(page).toMatch(/className="btn btn-block" onClick=\{onAchieve\}>Mark Achieved</);
  });

  it("Decision: \"Seven heads, each over one line. What was ruled out is as bold as what was chosen.\"", () => {
    const page = src("decisions/DecisionsFlow.tsx");
    expect(page).toContain('className="screen ruled dec-record"');
    expect(page).toContain('className="card dec-out"');
    // The type law: "state belongs in the ink, not the weight". What was ruled out is said in the quieter ink.
    expect(kit).toMatch(/\.screen\.dec-record \.dec-out \.conn-name \{ color: var\(--hg-secondary, var\(--tx-2\)\); \}/);
  });

  it("a label head is the Briefing's own group label, on the pages that name fields or a page's foot", () => {
    const rule = kit.slice(kit.indexOf("/* 19. THE SECOND TIER"));
    expect(rule).toMatch(/\.sh2\.sh2-label/);
    expect(rule).toMatch(/:is\(\.dec-record, \.start-ruled\)/);
    expect(rule).toMatch(/font-size: 11px; font-weight: 650;[^}]*text-transform: uppercase/);
    // Notes: "'Start Something' is larger than the areas' own heads". Communications: "Tools and settings weigh the same as mail."
    expect(src("notes/screens/NotesList.tsx")).toContain('className="sh2 sh2-quiet sh2-label"><span className="t">Start Something</span>');
    expect(src("messages/MessagesFlow.tsx")).toContain('className="sh2 sh2-quiet sh2-label"><span className="t">Tools</span>');
  });

  it("Start: \"The section heads are larger than the task's own name. Three buttons are cut at the edges.\"", () => {
    expect(kit).toMatch(/\.screen\.start-ruled \.start-title \{ font-size: calc\(30px \* var\(--type-scale, 1\)\)/);
    expect(kit).toMatch(/\.screen\.start-ruled \.start-support \{ flex-wrap: wrap;/);
  });

  it("Health Insights: \"A second page title under the first.\"", () => {
    const page = src("insights/InsightsPage.tsx");
    expect(page).not.toContain('<h1 className="core-title">See What Is Changing</h1>');
    expect(page).toContain('<div className="sh2 sh2-quiet"><span className="t">See What Is Changing</span></div>');
  });

  it("New Note and the monthly review wear the page's own look", () => {
    expect(src("notes/screens/Templates.tsx")).toContain('className="screen note-templates"');
    expect(kit).toMatch(/\.screen\.note-templates \.lib-name \{ font-size: var\(--t-name\); font-weight: var\(--w-name\);/);
    expect(kit).toMatch(/:is\(\.rep-wins \.rep-win, \.rep-grid \.stat-tile\) \{ background: var\(--hg-quiet\); box-shadow: none;/);
  });

  it("Contact, Tracker: \"A large gap in the middle of the page.\" What follows a head starts under the head", () => {
    expect(kit).toMatch(/html \.screen\.screen > \.sh2 \+ \.empty-state:not\(\.sheet-scrim \*, \.chat-ruled \*\) \{ flex: 0 0 auto; min-height: 0; justify-content: flex-start; \}/);
  });

  it("the menu's word is the page's own name", () => {
    expect(src("life/tabs/AreasTab.tsx")).toContain('<CorePage kicker="Your Life" title="All Areas"');
    expect(src("shell/Sidebar.tsx")).toContain('{ label: "System", route: "system"');
    expect(src("shell/Sidebar.tsx")).not.toContain("System and Backup");
    expect(src("settings/SystemPage.tsx")).toContain('<LargeTitleNav title="System"');
  });
});
