// @vitest-environment jsdom
//
// TODAY AFTER A FOCUS VISIT (audit 2026-09-29). Two findings, one cause, run
// through the real shell and the real Today:
//
//   - the Focus panel opened itself again every time he came back to Today
//     after dismissing it (shell clear() keeps the nonce, Today keyed on it);
//   - the first tap on Today's See All then landed on that full-screen panel
//     instead of the button under it, so "the first tap does nothing".
//
// The tap on See All is exercised here as well, so the door itself (Still Open
// -> Life on the first click, with no panel in front of it) stays pinned.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotesProvider, useTasks } from "../data/NotesProvider";
import { AppearanceProvider } from "../appearance/AppearanceProvider";
import { AuthProvider } from "../auth/AuthProvider";
import { todayISO } from "../tasks/grouping";
import AppShell from "./AppShell";

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
(Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {};

afterEach(() => { vi.useRealTimers(); });

const tab = (label: string) => screen.getByText(label, { selector: ".tab" });
const focusUp = () => screen.queryByText("Not This One") !== null;

// Every fold of the menu stands open, as if he left it so.
beforeEach(() => localStorage.setItem("jarvis.sidebar.v1", JSON.stringify({ doors: ["hub", "myday", "wellness", "yourlife", "memory", "about", "knows"] })));

describe("Today after a Focus visit", () => {
  it("Focus stays closed once dismissed, and the first tap on See All asks the talk bar", async () => {
    // Evening, so Today shows the Still Open list and its See All.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(new Date().setHours(21, 0, 0, 0)));

    let tasks: ReturnType<typeof useTasks> | null = null;
    function Grab() { tasks = useTasks(); return null; }
    const tree = (shell: boolean) => (
      <AppearanceProvider><AuthProvider><NotesProvider userId="u-today-focus-seeall"><Grab />{shell && <AppShell />}</NotesProvider></AuthProvider></AppearanceProvider>
    );
    const view = render(tree(false));
    await waitFor(() => expect(tasks).toBeTruthy());
    await act(async () => {
      await tasks!.createTask("Alpha", { due: todayISO() });
      await tasks!.createTask("Beta", { due: todayISO() });
    });
    view.rerender(tree(true));
    fireEvent.click(await screen.findByRole("button", { name: /^Menu/ }, { timeout: 8000 }));
    fireEvent.click(await screen.findByText("Full Day and Tasks", { selector: ".side-words" }, { timeout: 8000 }));
    await screen.findByText("Alpha", undefined, { timeout: 8000 });

    // THE ONE DOOR (remodel stage 1, Alfred's audit on Dave's order, 2026-12-19: "What should I do now is the Briefing's job and
    // the talk bar's job. A third place to ask is the old app."). No bolt opens a Focus panel any more, so nothing can sit in
    // front of See All.
    expect(screen.queryByLabelText("What should I do now")).toBeNull();
    expect(focusUp()).toBe(false);

    // The first tap on See All (Still Open) asks the question the list answered (remodel stage 2b, Alfred's audit 2026-12-19,
    // item 10: Tasks FOLDS IN, "anything else is a question for the talk bar"). The Tasks page is gone; Chat answers from the records.
    const seeAll = screen.getAllByText("See All").pop()!;
    expect(seeAll.closest(".sh2")).toHaveTextContent("Still Open");
    fireEvent.click(seeAll);
    expect(await screen.findByText("What's open?", undefined, { timeout: 8000 })).toBeInTheDocument();
  }, 40_000);
});
