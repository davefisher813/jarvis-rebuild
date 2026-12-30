// @vitest-environment jsdom
// SETTINGS IS A CLOSED LIST OF FIVE (Dave's W18 ruling, adopted 26 December 2026 under his word of that day, "I approve everything we need to do
// to move forward. Don't wait on me.", relayed by Alfred). The ruling, in the order's words:
//   "(1) You: his name and a 'Here's what I've noticed about how you work, correct me' door; (2) Your subscription; (3) Where your information
//    comes from; (4) Your data, two doors only: Take your data and Delete your information; (5) Voice and speaking. A control enters Settings only
//    if it is about the user or their account and changes rarely. Never in Settings: per-AI freedom rows, notification or check-in rhythm
//    controls, appearance or theme pickers, any 'advanced' section."
// This is the gate for it. A sixth line, or one of the pages that left coming back, fails here; adding one is his word, quoted here.
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NotesProvider } from "../data/NotesProvider";
import SettingsPage, { SETTINGS_FIVE } from "../more/SettingsPage";
import { AI_RULES, MOVED } from "./homes";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const FIVE = ["You", "Your Subscription", "Where Your Information Comes From", "Your Data", "Voice and Speaking"];
// What his ruling keeps out, by the word a page would wear.
const NEVER = /AI Control|May Do|What It Sees|Freedom|Permission|Notification|Interrupt|Quiet Hours|Check-In|Rhythm|Appearance|Theme|Advanced|System|Arrange/i;

describe("Settings: the closed five", () => {
  it("is exactly his five, in his order", () => {
    expect(SETTINGS_FIVE.map((l) => l.label)).toEqual(FIVE);
    expect(SETTINGS_FIVE.map((l) => l.route)).toEqual(["account", "subscription", "connections", "yourdata", "voice"]);
  });

  it("draws those five lines and nothing else to tap: no sixth line, no group, no search, no switch", () => {
    const { container } = render(<NotesProvider userId="u-five"><SettingsPage onNavigate={() => {}} /></NotesProvider>);
    expect([...container.querySelectorAll(".core-line-title")].map((n) => n.textContent)).toEqual(FIVE);
    expect(container.querySelectorAll("button, a, input, [role='switch']")).toHaveLength(5);
    expect(container.querySelector("h2, h3")).toBeNull();
    expect(container.querySelector("h1")!.textContent).toBe("Settings");
  });

  it("none of the five is a thing his ruling keeps out", () => {
    for (const l of SETTINGS_FIVE) expect(l.label, l.label).not.toMatch(NEVER);
  });

  it("every page that left has a home that is not Settings, and none of them is one of the five", () => {
    const five = new Set<string>(SETTINGS_FIVE.map((l) => l.route));
    for (const m of MOVED) { expect(five.has(m.route), m.label).toBe(false); expect(m.home, m.label).not.toBe("Settings"); }
    for (const must of ["aicontrol", "maydo", "sees", "notifsettings", "appearance", "system"]) expect(MOVED.map((m) => m.route), must).toContain(must);
  });

  // The homes are real: each host mounts the page as its guest, so the page's back says the host's name and never lands on Settings.
  it("each home opens its page as a guest", () => {
    const hosts: Record<string, string[]> = { "hub/HubFlow.tsx": AI_RULES.map((r) => r.route), "today/QuietHome.tsx": ["notifsettings"], "schedule/ScheduleFlow.tsx": ["booking"], "gym/GymFlow.tsx": ["training"] };
    for (const [file, routes] of Object.entries(hosts)) {
      const src = read(file);
      expect(src, file).toMatch(/<SettingsGuest\b/);
      if (file === "hub/HubFlow.tsx") expect(src).toMatch(/AI_RULES\.map/);
      else for (const r of routes) expect(src, `${file} opens ${r}`).toMatch(new RegExp(`<SettingsGuest route="${r}"`));
    }
    // Appearance and Arrange the Sidebar stand on the System page, which is found by the sidebar's search.
    const system = read("settings/SystemPage.tsx");
    expect(system).toMatch(/label="Appearance"/);
    expect(system).toMatch(/label="Arrange the Sidebar"/);
  });

  it("the flow's front is the five and nothing in it routes a page that left through the front page", () => {
    const flow = read("more/MoreFlow.tsx");
    expect(flow).toMatch(/return <SettingsPage onNavigate=\{\(r\) => setRoute\(r\)\} \/>;/);
    const front = read("more/SettingsPage.tsx");
    for (const m of MOVED) if (m.route !== "arrange" && m.route !== "sidebar") expect(front, m.label).not.toMatch(new RegExp(`route: "${m.route}"`));
  });

  it("the sidebar's search leads with the five by their names and still finds every page that left", () => {
    const side = read("shell/Sidebar.tsx");
    const list = side.slice(side.indexOf("const SETTINGS:"), side.indexOf("];", side.indexOf("const SETTINGS:")));
    const labels = [...list.matchAll(/label: "([^"]+)", route: "(\w+)"/g)].map((m) => [m[1]!, m[2]!]);
    expect(labels.slice(0, 5).map((l) => l[0])).toEqual(FIVE);
    for (const m of MOVED) if (m.route !== "arrange" && m.route !== "sidebar") expect(labels.map((l) => l[1]), m.label).toContain(m.route);
    // The old words still find the page that took their place.
    for (const old of ["account", "connections", "notifications", "quiet hours", "theme", "ai permissions", "export", "delete account", "spending limit", "microphone"]) expect(list.toLowerCase(), old).toContain(old);
  });
});
