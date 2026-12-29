import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { doorSays, readHowTo } from "./doors";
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

// A HOW-TO IS ANSWERED WITH THE DOOR (Dave, 28 December 2026: "Everything should be EASY for users"). The shape of the sentence: how or where, do or can, I,
// something done, to a kind of thing. One plain sentence and the one page.
describe("a how-to question is answered with one sentence and the page", () => {
  it.each([
    ["How do I add a goal?", "add", "Goals"], ["how can I make a reminder", "add", "Reminders"], ["how do i create a new task?", "add", "All Tasks"], ["where can I add a contact", "add", "Contacts"],
    ["how do I delete a note?", "delete", "Notes"], ["how do I mark a goal done?", "finish", "Goals"], ["how do I finish a task", "finish", "All Tasks"], ["how do I change an event", "change", "Schedule"],
    ["how do I get a deleted note back", "back", "Trash"], ["how do I restore a task", "back", "Trash"], ["how do I find a note", "see", "Notes"],
  ])("%s", (line, act, page) => { const h = readHowTo(line)!; expect(h.act).toBe(act); expect(h.door.label).toBe(page); expect(h.text).not.toMatch(/\u2014/); });
  it("says how in words he can type, and never names a part of the app he has not seen", () => {
    expect(readHowTo("How do I add a goal?")!.text).toBe("Type It Here, Like \u201cnew goal: read twelve books\u201d, or Add One in Goals");
    expect(readHowTo("how do I mark a goal done?")!.text).toBe("Type \u201cmark \u2026 achieved\u201d Here, or Open the Goal and Tap Mark Achieved");
    expect(readHowTo("how do I get a deleted note back")!.text).toBe("Type \u201cbring back\u201d and Its Name Here, or Find It in the Trash");
  });
  it.each(["how do I tell Marco I'm late", "how did the meeting go", "where do I meet Sam tomorrow", "how much did I spend", "how do I add a task for Marco", "how do I book a flight", "how do I cancel a meeting with Sam", "how do I get to the gym",
    "how are my goals", "add a goal", "how do I look", "where do I put the chairs"])("leaves alone: %s", (line) => expect(readHowTo(line)).toBeNull());
  it("a page asked for by name says where it is in plain words", () => {
    const says = (line: string) => { const d = readDoor(line)!; return doorSays(d.door, /^how\b/i.test(line)); };
    expect(says("where are my notes?")).toBe("Your Notes Are on Their Own Page");
    expect(says("where is my trash")).toBe("What You Delete Is Kept for 30 Days on Its Own Page");
    expect(says("where do I change my name?")).toBe("Your Name, Your Password and Sign Out Are on One Page");
    // No answer says "That Is on" a name he has never been shown.
    for (const line of ["where are my notes?", "where is the full task list", "where do I change the theme", "how do I turn off notifications", "where are my goals"]) expect(says(line)).not.toMatch(/^That Is on\b/);
  });
});
