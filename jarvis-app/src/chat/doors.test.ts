import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { SETTINGS, type SideDoors } from "../shell/Sidebar";
import { DOORS, doorBy, readDoor } from "./doors";

// "OPEN MY CALENDAR" REACHES EVERYTHING THE MENU DOES (Dave, 26 December 2026). The sidebar is the one map of the app, so a page added there and
// not here would be one he can tap and cannot ask for.

const said = (line: string) => { const d = readDoor(line); return d && `${d.go ? "opens" : "points to"} ${d.door.label}`; };

describe("every page the menu holds can be asked for", () => {
  it("the places and the Brain's pages, by the menu's own keys and names", () => {
    const src = readFileSync("src/shell/Sidebar.tsx", "utf8");
    const lines = [...src.matchAll(/\{ key: "([a-z]+)", label: "([^"]+)"/g)].map((m) => ({ key: m[1]!, label: m[2]! }));
    // What is not a page: the conversation he is already in, and the four that do something where they stand.
    const acts = new Set(["main", "new", "capture", "arrange", "permissions", "sidebar"]);
    const pages = lines.filter((l) => !acts.has(l.key) && !l.key.startsWith("recent"));
    expect(pages.length).toBeGreaterThan(20);
    for (const l of pages) expect(doorBy(l.key)?.label, l.key).toBe(l.label);
  });
  it("every setting, each on its own page", () => {
    for (const s of SETTINGS) expect(doorBy("set-" + s.route), s.label).toBeTruthy();
  });
  it("each answers to its own name", () => {
    const deaf = DOORS.filter((d) => readDoor(`open ${d.label}`)?.door.key !== d.key).map((d) => d.label);
    // "Open you" is nothing anybody says: that page answers to account, password and sign out.
    expect(deaf).toEqual(["You"]); expect(said("open my account")).toBe("opens You");
  });
  it("and opens through the menu's own door", () => {
    const d = { place: vi.fn(), brain: vi.fn(), setting: vi.fn(), needs: vi.fn(), reminders: vi.fn(), list: vi.fn(), training: vi.fn(), ask: vi.fn(), coach: vi.fn() } as unknown as SideDoors;
    for (const x of DOORS) x.open(d, "health");
    expect(d.place).toHaveBeenCalledWith("schedule"); expect(d.brain).toHaveBeenCalledWith("contacts"); expect(d.setting).toHaveBeenCalledWith("maydo");
    expect(d.training).toHaveBeenCalledWith("health"); expect(d.list).toHaveBeenCalledWith("goals");
  });
});

describe("told to open it, it opens; asked where it is, he is shown", () => {
  it.each([
    ["open my calendar", "opens Schedule"], ["take me to finances", "opens Finances"], ["go to settings", "opens Settings"], ["pull up my email", "opens Communications"],
    ["show me the way to my contacts", "opens Contacts"], ["open my tasks", "opens All Tasks"], ["go to my task list", "opens All Tasks"], ["where is the full task list", "points to All Tasks"],
    ["open full day", "opens Full Day and Tasks"], ["open waiting on", "opens Waiting On"], ["start my workout", "opens Training"], ["open the monthly review", "opens Insights"],
    ["where do I change the theme", "points to Appearance"], ["how do I turn off notifications", "points to When It Interrupts You"], ["turn off notifications", "points to When It Interrupts You"],
  ])("%s", (line, want) => expect(said(line)).toBe(want));
  it.each(["change my schedule", "open the garage", "open a savings account Friday", "where is Marco", "go to the bank", "take me off the list"])("not a page: %s", (line) => expect(said(line)).toBeNull());
});
