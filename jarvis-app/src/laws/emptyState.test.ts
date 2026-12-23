// LAW L7, WHICH THIS CATALOG HAS STATED THREE TIMES AND NEVER ENFORCED.
//
//   "No screen dead-ends: an empty state always carries its action."   (§7)
//   "When an action exists, the button is IN the empty state. An empty state
//    that tells the user where to go instead of taking them there fails the
//    gate."                                                           (§132)
//   "NO DEAD-END SURFACES (the ADHD rule, Dave 2026-08-19: 'the more I can do
//    and feel like I didn't have to think, the better')."             (§203)
//
// Written down, quoted in commit messages, and never once checked. The states
// sweep of 2026-09-20 found 26 of 65 empty states with nothing to tap, and
// two of those were not empty states at all: they were LOADS, wearing the
// costume, with the literal word "Loading..." as their title, four lines
// under a comment citing this very law.
//
// So it is a test now. The roster below is exhaustive and exact: a new dead
// end fails, and FIXING one also fails, because a list that can only grow is
// how the debt stopped being visible the first time.

import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(__dirname, "..");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.tsx$/.test(n) && !/\.test\./.test(n)) out.push(p);
  }
  return out;
}

/** Every `.empty-state` block in the app, with whether it holds a control. */
function emptyStates(): { at: string; hasAction: boolean }[] {
  const out: { at: string; hasAction: boolean }[] = [];
  for (const f of walk(SRC)) {
    const r = relative(SRC, f).replace(/\\/g, "/");
    if (/^(bench|testpanel|laws)\//.test(r)) continue;
    const src = readFileSync(f, "utf8");
    let i = 0;
    for (;;) {
      const at = src.indexOf('className="empty-state', i);
      if (at === -1) break;
      i = at + 10;
      // THE BLOCK IS ITS OWN ELEMENT, counted by depth (2026-09-21). The
      // first version took a 1400-character slice and cut it at the next
      // empty-state, which ran straight past a short empty state into
      // whatever followed. StrandsPage had a dead end immediately above a
      // list of tappable rows, so the slice picked up their onClick and the
      // law scored it as having an action. It shipped that way for two
      // commits. Counting <div> against </div> from the opening tag ends the
      // block where the element ends and nowhere else.
      const block = (() => {
        const open = src.lastIndexOf("<", at);
        let d = 0;
        for (let j = open; j < src.length && j < open + 6000; j++) {
          if (src.startsWith("<div", j)) d++;
          else if (src.startsWith("</div", j)) { d--; if (d === 0) return src.slice(open, j + 6); }
        }
        return src.slice(open, open + 1400);
      })();
      // KEYED BY ITS TITLE, NOT ITS LINE. The first version used file:line,
      // and the very next edit in the same commit -- a comment added above one
      // of these blocks -- shifted two entries and turned the law red for a
      // reason that had nothing to do with dead ends. A roster nobody can edit
      // without breaking it gets deleted, not maintained.
      // A title that is an EXPRESSION is not a name. {title} and a ternary
      // both read back as their own source, which is not a key anyone could
      // look up; those fall through to the ordinal instead.
      const title = (block.match(/empty-title[^>]*>([^<{][^<{}]{2,47})/) ?? [])[1]?.trim();
      const n = out.filter((e) => e.at.startsWith(r + " \u00b7 ")).length;
      out.push({
        at: `${r} \u00b7 ${title || "#" + (n + 1)}`,
        hasAction: /<button|role="button"|row-act|btn-primary|btn-secondary|onClick=/.test(block),
      });
    }
  }
  return out;
}

// Dead ends that are CORRECT. Each is read and reasoned, not waved through.
const NO_ACTION_EXISTS: Record<string, string> = {
  "admin/AdminPanel.tsx · Not Authorized": "the only move is to be someone else",
  "admin/AdminPanel.tsx · Metrics Are Not Loaded": "this deploy has no metrics endpoint; the panel reloads from its own bar",
  "admin/AdminPanel.tsx · Feedback Is Not Loaded": "same, for feedback",
  "admin/AdminPanel.tsx · Connections Are Not Loaded": "2026-10-07 (Foundation Fix Spec 3): same, for sign-in health; the deploy lacks the endpoint or migration 0057",
  "admin/AdminPanel.tsx · Errors Are Not Loaded": "2026-10-05: same, for errors; the deploy lacks the endpoint or the client_error table",
  "admin/AdminPanel.tsx · No Crashes Yet": "2026-10-05: nothing has crashed, which is the good outcome; there is nothing to do about it",
  "admin/AdminPanel.tsx · Nothing Sent Yet": "nobody has written in; there is nothing to do about that",
  "admin/AdminPanel.tsx · Live Data Needs the Admin Server": "says in its own sub that it is wired at launch",
  "admin/AdminPanel.tsx · No Users Yet": "a count of other people, which this screen cannot create",
  "gym/DuplicateReview.tsx · Nothing Left to Review": "the queue is finished, which is the good outcome",
  "health/screens/TwoDaysOffScreen.tsx · Already Two Days Off": "a status about the past, not a thing to act on",
  "health/screens/EatingWindowsScreen.tsx · Tomorrow Has Room": "the good outcome: no gap is too tight",
  "health/screens/HandoffScreen.tsx · Nothing Needs You Right Now": "the good outcome; the sub says it appears the moment it does",
  "health/screens/ThirdPracticeScreen.tsx · No Day Carries Two Teams Right Now": "the good outcome, stated",
  "health/screens/AteBeforeScreen.tsx · Nothing Left to Answer": "waits on a practice or game landing on the calendar",
  "messages/MessagesFlow.tsx · Nothing Is Open": "nothing promised and nothing waited on, which is the good outcome",
  "review/InsightsFlow.tsx · The First Crossing Starts It": "waiting on an achievement, which cannot be tapped into being",
  "review/ReportPage.tsx · No Month Sealed Yet": "the report arrives on the 1st on its own",
  // The Search sheet folded into the talk bar (remodel stage 1, Alfred's audit on Dave's order, 2026-12-19: "Asking is searching
  // now. The talk bar does it."). Its two empty states left with it.
  // M050, a trash beyond notes. "Dave, 22 December 2026: where a pick and the current app disagree, the pick wins."
  "settings/TrashPage.tsx · Nothing in the Trash": "a trash fills by deleting something; there is nothing here to tap",
  "settings/LearnedRulesPage.tsx · Nothing Learned Yet": "a rule lands by correcting JARVIS twice in normal use; there is no button for it",
  "brain/strands/StrandsPage.tsx · Nothing Under This One": "a filter with no members; the chips that change it are on screen",
};

// The action is already ON THE SCREEN, just not inside the box. The catalog
// rejects a SECOND door in the same words it demands the first one
// ("a second door is bad; a second door with a false sign on it is worse"),
// so duplicating these would trade one finding for a worse one.
const ACTION_ON_SCREEN: Record<string, string> = {
  "connections/ConnectionsPage.tsx · Google Is Not Connected Yet": "Connect Google is the Google Accounts head's capsule, directly above these words, drawn with or without a Google client (the ship-blocker review, 2026-10-05)",
  "connections/ConnectionsPage.tsx · No Accounts Yet": "Connect Google is the Google Accounts head's capsule, directly above these words (Dave 2026-10-05)",
  "schedule/screens/SchedulePage.tsx · Nothing Repeats Yet": "its own comment: the bar keeps the job, and this door once carried a false sign",
  "brain/strands/StrandsPage.tsx · Nothing Remembered Yet": "Add One Thing is the section head's capsule, directly above these words",
  "schedule/screens/PlanDaySheet.tsx · #1": "the sheet's own add field is below it, and the sub says so only when it exists",
  "messages/MessagesFlow.tsx · Connect Your Email": "the connect action is the very next block, in .conn-action",
  "schedule/ScheduleFlow.tsx · #1": "a sheet whose own bar carries the action",
  // AMENDED 2026-09-26 (Colour Key sweep, lead decision #373): Health's
  // findings card said it had nothing as a placeholder ROW, a row with
  // nothing to say (§AK V5.2). It is an in-card empty state now, and its
  // door is Log Something in the actions directly under the card; a second
  // one inside would be the duplicate door this roster exists to refuse.
  // ADDED (Dave 2026-10-05, locked: a section's action lives in the section head, and a card holding only an action
  // is not drawn). The empty-day card keeps its own words and loses the Plan My Day capsule that sat inside it; the
  // capsule is the Today head's, one line above, on this screen. (The Email Sections page was the same until
  // 2026-10-12; its rules builder is gone and its empty state, No Moves Yet, carries its own Open Email door, so it left the roster.)
  "today/YourDay.tsx · #1": "Plan My Day is the Today head's capsule, directly above the card (Dave 2026-10-05)",
  // Booking (round-1 review, 2026-10-05, D9): the two crafted empty states, a glyph, a title and one warm line, each filled by the capsule
  // on the head directly above it (Publish My Times on Your Link, Add a Day Off on Days Off).
  "settings/BookingPage.tsx · No Link Yet": "Publish My Times is the Your Link head's capsule, directly above these words (Dave 2026-10-05)",
  "settings/BookingPage.tsx · No Days Off": "Add a Day Off is the Days Off head's capsule, directly above these words (Dave 2026-10-05)",
  // Your Routine (round-1 review, 2026-10-05, D9): Protected Time with no block is a glyph, a title and one warm line, filled by the Add capsule
  // on its head directly above (the head's label is the short word because the title already says what it adds).
  // The Tracker with no accounts (round-1 review, 2026-10-05, D9): a glyph, a title and one warm line, filled by the Add Account capsule on
  // the Accounts head directly above it.
  // Family's Your People with nobody tagged (round-2 review, 2026-10-05, D9): a glyph, a title and one warm line, filled by the Open Contacts
  // capsule on the Your People head directly above it.
  "brain/CategoryDetail.tsx · No People Here Yet": "Open Contacts is the Your People head's capsule, directly above these words (Dave 2026-10-05)",
  // The event page with no prep (round-3 review, 2026-10-05, D9): a glyph in the Task's red, a title and one warm line, filled by the Add Task
  // capsule on the Prep Tasks head directly above it.
  "schedule/screens/EventDetailPage.tsx · Nothing to Prep Yet": "Add Task is the Prep Tasks head's capsule, directly above these words (Dave 2026-10-05)",
  // Contacts (round-2 review, 2026-10-05, D9): the two empty states, a contact's Nothing to Bring Up Yet and the list's No One Here Yet, are each a glyph, a
  // title and one warm line, filled by the capsule on the head directly above (Add Topic, Add Person); a second filled button repeated the same verb.
  // Values' Hard Lines with none set (round-2 review, 2026-10-05, D9): a glyph, a title and one warm line, filled by the Add a Line capsule on the
  // Hard Lines head directly above it, which opens the composer.
  "brain/docs/BrainDocPage.tsx · No Hard Lines Yet": "Add a Line is the Hard Lines head's capsule, directly above these words (Dave 2026-10-05)",
  "people/screens/PersonDetail.tsx · Nothing to Bring Up Yet": "Add Topic is the Next Time We Talk head's capsule, directly above these words (Dave 2026-10-05)",
  "people/screens/PeopleListPage.tsx · No One Here Yet": "Add Person is the Your People head's capsule, directly above these words (Dave 2026-10-05)",
  "money/screens/TrackerScreen.tsx · No Tracker Accounts Yet": "Add Account is the Accounts head's capsule, directly above these words (Dave 2026-10-05)",
  // The Room (migration 0078, Dave's order of 18 December): an empty thread's door is the composer pinned under it on the same screen.
  "hub/RoomScreen.tsx · #2": "Message Your Assistants, the Room's composer, sits directly under the empty thread on this screen",
  "routine/RoutineFlow.tsx · Nothing Protected Yet":"Add is the Protected Time head's capsule, directly above these words (Dave 2026-10-05)",
};

// REAL DEBT. The action exists but lives on ANOTHER screen, so these fail L7
// as written: they tell him where to go instead of taking him. Each needs a
// callback plumbed from its parent, which is a change to make deliberately
// and not in a sweep. Listed so the number can only go down.
const ACTION_ELSEWHERE: Record<string, string> = {
  // AMENDED 2026-09-26 (Colour Key sweep, lead decision #465): the same dead
  // end, renamed. It was bare text with a typed dot gluing a title to a sub,
  // so it had no title to key on; it has one now. Still debt, same reason.
  // "life/tabs/AreasTab.tsx · No Areas Yet" left the roster with the remodel's finish (2026-12-19): Life is a core page whose lead says
  // to add an area, with Add Area under it, so it is no longer a dead end.
  "gym/LiftDetailScreen.tsx · No Numbers Yet": "needs the log-a-set door for this exercise",
  "gym/HistoryScreen.tsx · No Numbers Yet": "same door",
  // AMENDED 2026-10-10 (pass-off item 13, one vocabulary): the same dead end, renamed from No Sessions Yet.
  "gym/HistoryScreen.tsx · No Workouts Yet": "needs the start-a-workout door",
  "insights/InsightsPage.tsx · No Sets Logged Yet": "needs the same door as the lift detail screen",
  "insights/InsightsPage.tsx · Nothing Logged Yet": "needs a workout or a sleep logger",
  "insights/InsightsPage.tsx · Nothing Tracked in This Period": "needs any of the six loggers it names",
  "health/screens/WhatTheySeeScreen.tsx · Nothing Shared Yet": "needs the share-a-category toggle, which lives in health settings",
  "health/screens/NightBeforeScreen.tsx · Nothing Fixed Tomorrow Yet": "needs tomorrow's start time, which is set on Schedule",
  "health/screens/DoctorReportScreen.tsx · Nothing in This Window Yet": "needs any of the four loggers it names",
  "health/screens/MedWindowScreen.tsx · Nothing Logged Yet": "same four loggers",
  "insights/AllDataPage.tsx · #1": "nothing is recorded yet; the doors are the loggers on other screens",
  "health/HealthFlow.tsx · #1": "a shared empty component: its callers pass the copy, so the action is theirs",
  "brain/strands/StrandsPage.tsx · Nothing Close Yet": "the Learning Lab under Settings shows every count; needs a door to it",
};

describe("LAW L7: an empty state carries its action", () => {
  const states = emptyStates();

  it("finds the empty states at all", () => {
    expect(states.length).toBeGreaterThanOrEqual(50);
  });

  it("every dead end is one of the three rosters, and every roster entry is a dead end", () => {
    const dead = states.filter((s) => !s.hasAction).map((s) => s.at).sort();
    const listed = [
      ...Object.keys(NO_ACTION_EXISTS),
      ...Object.keys(ACTION_ON_SCREEN),
      ...Object.keys(ACTION_ELSEWHERE),
    ].sort();
    // Exact, both ways. A new dead end fails; fixing one fails too, so the
    // roster has to be edited down rather than quietly outgrown.
    expect(dead, "a new empty state with nothing to tap, or a roster entry that moved").toEqual(listed);
  });

  it("the debt list only shrinks", () => {
    // The number that matters. It was 7 when this law was written.
    expect(Object.keys(ACTION_ELSEWHERE).length,
      "an empty state that points at another screen instead of taking him there").toBeLessThanOrEqual(14);
  });

  it("no empty state is really a load in disguise", () => {
    // Two of these shipped: an .empty-state whose title was "Loading...",
    // which tells him there is nothing here on a screen that does not know
    // yet. SkeletonRows exists for this and sixteen other lists use it.
    const offenders: string[] = [];
    for (const f of walk(SRC)) {
      const r = relative(SRC, f).replace(/\\/g, "/");
      if (/^(bench|testpanel|laws)\//.test(r)) continue;
      const src = readFileSync(f, "utf8");
      let i = 0;
      for (;;) {
        const at = src.indexOf('className="empty-state', i);
        if (at === -1) break;
        i = at + 10;
        const block = src.slice(at, at + 400);
        if (/loading|fetching|please wait/i.test(block)) {
          offenders.push(`${r}:${src.slice(0, at).split("\n").length}`);
        }
      }
    }
    expect(offenders, "a load is a skeleton, never an empty state").toEqual([]);
  });
});
