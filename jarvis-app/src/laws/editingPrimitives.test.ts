// LAWS (editing coverage map, universal mechanics): the six editing
// primitives exist EXACTLY ONCE. Inline text edit, chip picker, drag
// controller, swipe controller, undo stack, stepper. Surfaces configure them,
// never reimplement them; a second implementation of any primitive is a
// review-blocking violation, which is what this file makes literal.
//
// Stepper was added 2026-08-23, after being found already duplicated. That is
// the pattern to watch: a primitive nobody named is a primitive nobody
// protected, and the copy is always the worse one.

import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { pushUndo, undoLast, undoDepth, clearUndo } from "../shared/undoStack";

const SRC = join(__dirname, "..");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(p);
  }
  return out;
}

const FILES = walk(SRC).filter((f) => !f.includes("bench"));
const rel = (f: string) => relative(SRC, f).replace(/\\/g, "/");
const read = (f: string) => readFileSync(f, "utf8");

describe("law: one inline-edit primitive", () => {
  // THE WRITING SYSTEM (2026-09-14) adds the second editing primitive: the
  // shared document editor (shared/DocEditor.tsx) for anything longer than a
  // line, built on Tiptap. InlineEdit stays the one-line field. Tiptap is
  // mounted in that one file and nowhere else; a surface that wants a
  // document configures DocEditor, it never imports the editor library.
  it("the document editor library is imported only inside shared/DocEditor.tsx", () => {
    const offenders = FILES.filter(
      (f) => rel(f) !== "shared/DocEditor.tsx" && /from "@tiptap\//.test(read(f)) && !/^import type /m.test(read(f).split("\n").filter((l) => l.includes("@tiptap")).join("\n")),
    ).map(rel);
    expect(offenders).toEqual([]);
  });

  it("contentEditable is used only inside shared/InlineEdit.tsx", () => {
    const offenders = FILES.filter(
      (f) => rel(f) !== "shared/InlineEdit.tsx" && read(f).includes("suppressContentEditableWarning"),
    ).map(rel);
    expect(offenders).toEqual([]);
  });
});

describe("law: one swipe controller", () => {
  // 22 December 2026: shared/useTouchMoves.ts is the second reader, and it moves no row. It holds the two moves of the whole app (a sheet pulled
  // down by its top, a swipe in from the screen's edge), once each on the document, so no component reads a coordinate for either.
  it("raw touch coordinates are read only inside shared/useSwipe.ts and the app-wide shared/useTouchMoves.ts", () => {
    // touches[0].clientX is the gesture controller's job. A component that
    // reads it is reimplementing the swipe.
    const offenders = FILES.filter(
      (f) => !["shared/useSwipe.ts", "shared/useTouchMoves.ts"].includes(rel(f)) && /touches\[0\]!?\.client[XY]/.test(read(f)),
    ).map(rel);
    expect(offenders).toEqual([]);
  });

  // SHARED-F-21 (2026-09-05): the controller's first contract line says
  // "horizontal claims the gesture (page must not scroll)", and the call that
  // was supposed to enforce it (useSwipe.ts:68's preventDefault) cannot:
  // React 18 registers touchmove on the root as passive
  // (react-dom.development.js:9172-9173), so it is ignored. What actually
  // claims the gesture is `touch-action: pan-y` on the moving element. Most
  // rows had it by luck; .notice-card and the bare .swipe-shell did not, and
  // a diagonal swipe on a Today notice or a notification revealed the actions
  // AND scrolled the list at the same time.
  //
  // So the roster is explicit, the same shape the 44px law uses: a new swipe
  // surface fails this until it says which class carries its pan-y.
  it("every swipe surface's moving element carries touch-action: pan-y", () => {
    const SURFACES: Record<string, string> = {
      "tasks/screens/TasksPage.tsx": "task-row",
      "today/NoticeCard.tsx": "notice-card",
      // The dealt row on Today renders the notice row's own markup, so it
      // moves the same element and takes the same pan-y (2026-09-16).
      "today/MoveHeadliner.tsx": "notice-card",
      "notes/screens/NotesList.tsx": "task-row",
      "messages/MailSwipe.tsx": "task-row",
      "messages/LetGoSwipe.tsx": "task-row",
      "gym/SetStrip.tsx": "set-chip",
      "schedule/screens/DayRow.tsx": "sched-row",
      "schedule/screens/LockedRow.tsx": "sched-row",
      // UP-CORE-15 (2026-09-05): swipe right completes, so the reminders strip
      // (.rem-row) took the same pan-y and the same snap-back transition the
      // task rows carry. (The Today, Notifications and bill rows moved to
      // SwipeShell and MoneyRow on 2026-10-05; their old entries are gone.)
      "today/RemindersStrip.tsx": "rem-row",
      // Dave 2026-09-10: "Make sure the days and history ect have that
      // action. It's way too hard to delete stuff especially." The gym had
      // no gesture at all; shared/SwipeDelete is the small version of the
      // pattern and .swipe-row is its moving element.
      "shared/SwipeDelete.tsx": "swipe-row",
      // THE ROW MODEL (Dave 2026-10-05, locked): clean rows, swipe left is the one quick verb, swipe right
      // completes. These rows were rebuilt to it and each moves one element, named here with the class that carries
      // its pan-y. The rest of the Today list now rides MoveHeadliner's SwipeShell (already listed above).
      // A project row is the task row in a goal card; its swipe is Close and Move.
      "bigger/ProjectRowRuled.tsx": "task-row",
      // The goal row (swipe right: Achieved, swipe left: Delete) and the generic ruled row (a project's steps, a goal's milestones).
      "bigger/GoalRowRuled.tsx": "task-row",
      "shared/RuledSwipe.tsx": "task-row",
      // The Reminders page row moves the .rem-card inside .task-swipe, which .task-swipe > .rem-card gives pan-y.
      "tasks/screens/RemindersPage.tsx": "rem-card",
      // A bill, a receipt or an account row on Money: the money page's own .task-row (Mark Paid, Pay, Track).
      "money/MoneyRow.tsx": "task-row",
      // An Anytime block on the day (Drop) and a proposed block (Book It, Anytime).
      "schedule/screens/AnytimeRow.tsx": "anytime-row",
      "schedule/screens/ProposedRow.tsx": "sched-row",
      // A program day, a lift and a duplicate pair: the gym's records, on shared/SwipeDelete's cousin.
      "gym/GymSwipeRow.tsx": "swipe-row",
      // Every banner, notice and alert (Dave, 22 December 2026: "Users should be able to swipe notifications away.").
      "shared/SwipeAway.tsx": "swipe-away",
    };
    const css = read(join(SRC, "styles", "components.css")) + read(join(SRC, "styles", "ruled.css"));
    const usesSwipe = FILES.filter((f) => rel(f) !== "shared/useSwipe.ts" && /from "[^"]*shared\/useSwipe"/.test(read(f))).map(rel);
    expect(usesSwipe.filter((f) => !(f in SURFACES)), "a new swipe surface must name the class that carries its pan-y").toEqual([]);
    const bare: string[] = [];
    for (const [file, cls] of Object.entries(SURFACES)) {
      if (!usesSwipe.includes(file)) continue; // the surface was retired; the roster entry is harmless
      const rule = new RegExp("\\.(?:[a-z0-9-]+\\s+)?" + cls + "\\b[^{}]*\\{[^}]*touch-action:\\s*pan-y");
      if (!rule.test(css)) bare.push(file + " (." + cls + ")");
    }
    expect(bare, "the moving element's class must say touch-action: pan-y").toEqual([]);
  });

  // UP-CORE-15 (2026-09-05), option A: "swipe right completes / left defers on
  // EVERY list." Every list where a row can be FINISHED answers to the same
  // gesture; the ones where nothing can be finished say so here, with the
  // reason, rather than quietly not having it. An event has no "done" and a
  // note has nothing to complete: those are the opt-outs the option names.
  it("every swipe surface completes on a right swipe, or says why it cannot", () => {
    const NO_RIGHT: Record<string, string> = {
      "today/NoticeCard.tsx": "a notice is dismissed, never completed; the hold opens its tuning sheet instead",
      "notes/screens/NotesList.tsx": "a note has nothing to complete (option A's own opt-out)",
      "schedule/screens/DayRow.tsx": "an event has no done; attendance would be a new field (option B, not taken)",
      "schedule/screens/LockedRow.tsx": "a protected block is a container, not work",
      "messages/MailSwipe.tsx": "mail completes by archiving, which is the LEFT reveal's own verb",
      "messages/LetGoSwipe.tsx": "letting go is the whole gesture; a second verb would fight it",
      "gym/SetStrip.tsx": "a set is logged by its own big button, mid-lift, with numbers attached",
      "shared/SwipeDelete.tsx": "a program day and a logged session are records; a record has nothing to complete",
      // gym/GymSwipeRow.tsx left this list on 28 December 2026 (Dave: "We should have swipe actions in Haigen. On all items that make sense."):
      // it is the wrap-any-line row, and a line with a finish names it (`complete`: Handled, Restore, Done). A day, a lift and a duplicate
      // pair still pass none, so they still do not move right.
    };
    const usesSwipe = FILES.filter((f) => rel(f) !== "shared/useSwipe.ts" && /from "[^"]*shared\/useSwipe"/.test(read(f))).map(rel);
    const bad: string[] = [];
    for (const f of usesSwipe) {
      const declares = /onRightCommit/.test(read(join(SRC, f)));
      if (!declares && !(f in NO_RIGHT)) bad.push(f);
      if (declares && f in NO_RIGHT) bad.push(f + " (declares a right action and is also listed as opting out)");
    }
    expect(bad, "a swipe surface either completes on a right swipe or names its reason here").toEqual([]);
  });
});

describe("law: one drag controller", () => {
  it("list reordering pointer math lives only in shared/ReorderList.tsx (and the one sanctioned schedule drop zone)", () => {
    // setPointerCapture is the marker of a drag implementation. ReorderList
    // is the primitive; SchedulePage's task-to-grid drop zone predates the
    // map and is pinned here so a NEW drag cannot ship outside the primitive
    // without failing this law and being looked at.
    // PlanStrip (2026-08-20) is the third and last: dragging a block along a
    // proportional TIMELINE is not list reordering. There is no list, no
    // sibling order, and no drop index; there is one axis mapping x to a
    // minute. Forcing it through the reorder primitive would mean teaching
    // that primitive about time, which is how a primitive stops being one.
    // The conditioning face's slide-to-finish (2026-09-02) is the same
    // exception for the same reason: one knob on one axis, no list, no
    // drop index. A finish gesture is not a reorder.
    const SANCTIONED = new Set([
      "shared/ReorderList.tsx",
      "schedule/screens/SchedulePage.tsx",
      "schedule/screens/PlanStrip.tsx",
      "gym/ConditioningFace.tsx",
    ]);
    const offenders = FILES.filter(
      (f) => !SANCTIONED.has(rel(f)) && /setPointerCapture|releasePointerCapture/.test(read(f)),
    ).map(rel);
    expect(offenders).toEqual([]);
  });
});

// SHARED-F-15 (2026-09-05): these three exercise the stack in isolation, and
// that is all that has ever exercised it: no app code calls pushUndo, so the
// stack is empty in production and clearUndo on sign-out clears nothing. The
// cases stay because the primitive stays (see shared/undoStack.ts's header
// for the fork), but they prove the mechanism, never that a surface reaches
// it. The Undo people actually tap is the toast's, and law "an Undo sets a
// state, it never toggles one" is what guards that one.
describe("law: the undo stack", () => {
  it("push, undo, and depth behave as a stack", async () => {
    clearUndo();
    const hits: string[] = [];
    pushUndo({ label: "first", revert: () => { hits.push("first"); } });
    pushUndo({ label: "second", revert: () => { hits.push("second"); } });
    expect(undoDepth()).toBe(2);
    const undone = await undoLast();
    expect(undone!.label).toBe("second");
    expect(hits).toEqual(["second"]);
    expect(undoDepth()).toBe(1);
    await undoLast();
    expect(await undoLast()).toBeNull();
    expect(hits).toEqual(["second", "first"]);
  });

  it("sign-out clears the stack (one user's edits never undo into another session)", () => {
    clearUndo();
    pushUndo({ label: "x", revert: () => { /* noop */ } });
    clearUndo();
    expect(undoDepth()).toBe(0);
  });

  it("the auth provider actually clears the stack on sign-out", () => {
    const src = read(join(SRC, "auth", "AuthProvider.tsx"));
    expect(src).toMatch(/clearUndo\(\)/);
  });
});

describe("law: the primitives exist where surfaces expect them", () => {
  // Six since 2026-08-23. Stepper joined because it had already been copied:
  // gym/ExerciseSheet had the real one and gym/SessionScreen had a stripped
  // copy that dropped tap-to-type, which is the only thing that makes a
  // stepper bearable past about ten taps. Nothing caught it, because a
  // primitive that is not named here is a primitive nothing protects.
  // AMENDED 2026-09-02: the one-field picker is HeadMenu (the value that
  // opens the dropdown, ruled on the task sheet and worn by every form
  // sheet and the project page since). ChipPicker, the chip that unfolded
  // into an option row, had no caller left and is gone; the mechanics it
  // guaranteed (tap is the answer and the save, no sheet, no navigation)
  // are HeadMenu's.
  it("all six primitives are present in shared/", () => {
    const names = readdirSync(join(SRC, "shared"));
    for (const p of ["InlineEdit.tsx", "HeadMenu.tsx", "ReorderList.tsx", "useSwipe.ts", "undoStack.ts", "Stepper.tsx"]) {
      expect(names).toContain(p);
    }
  });

  it("there is ONE stepper, and it is the shared one", () => {
    const bad: string[] = [];
    for (const f of FILES) {
      if (rel(f) === "shared/Stepper.tsx") continue;
      const src = read(f);
      // A local component named Stepper, or a hand-rolled .stepper wrapper,
      // is the copy this law exists to stop.
      if (/function\s+Stepper\s*\(/.test(src)) bad.push(rel(f) + ": declares its own Stepper");
      if (/className="stepper"/.test(src)) bad.push(rel(f) + ': hand-builds className="stepper"');
    }
    expect(bad).toEqual([]);
  });
});
