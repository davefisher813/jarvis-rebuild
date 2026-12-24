import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// ONE EDITOR, NOT TWO -- D1, and LAST TIME -- D2 (Training Catalog V2,
// approved 2026-08-31). Source pins, same idiom as fsCard.test.ts: the
// engine behavior is tested in strip/liveSession/prs tests; these pin the
// UI wiring so a refactor cannot quietly bring the second editor back or
// unplug the ghosts.

const src = (f: string) => readFileSync(join(__dirname, f), "utf8");

describe("D1: the exercise sheet has one editor", () => {
  const sheet = src("ExerciseSheet.tsx");

  it("Quick Setup and its Generate button are gone", () => {
    expect(sheet).not.toContain("Quick Setup");
    expect(sheet).not.toContain("Generate Identical");
    expect(sheet).not.toContain("quickCount");
    expect(sheet).not.toContain("quickTarget");
  });

  it("the strip is edited in place through the bulk helpers", () => {
    expect(sheet).toContain("resizeStrip(s, n)");
    expect(sheet).toContain("applyToAll(kind, s, f.key, n)");
    expect(sheet).toContain("Customize Individual Sets");
  });

  it("the count and target rows are always out; the strip opens only for a plan that varies (2026-09-14)", () => {
    expect(sheet).toMatch(/useState\(mode === "edit" && !isUniformStrip\(kind, sets\)\)/);
    expect(sheet).not.toContain("bulkOpen");
  });

  it("the Customize row says whether the plan is uniform", () => {
    expect(sheet).toMatch(/isUniformStrip\(kind, sets\) \? "Uniform" : "Varies by Set"/);
  });
});

describe("D2: last time is wired everywhere sets render", () => {
  it("the session screen shows the header line and per-set ghosts with tap-to-match", () => {
    const s = src("SessionScreen.tsx");
    // GYM-F-04 (2026-09-05): the EXERCISE, not its current name, so a
    // rename keeps the whole D2 surface pointed at the same history.
    // AMENDED 2026-09-27 (Dave: "default to the week prior"): the same
    // calls, preferring the last session of THIS workout day (lastOpts).
    expect(s).toContain("lastHeader(history, exercise, exercise.kind, lastOpts)");
    // AMENDED 24 December 2026 (the workout redesign, Dave: "a new design"): what a lift opens at is one function (opening.ts), so the page can
    // open the partner's lift of a superset by the same rules; the calls moved there with it.
    expect(src("opening.ts")).toContain("lastSessionFor(history, exercise, exercise.kind, { preferDayId: live.dayId })");
    expect(s).toContain("const lastOpts = { preferDayId: live.dayId };");
    // And the prefill reads the hit whatever Show Last says; only the chips
    // and Match ask the setting.
    expect(src("opening.ts")).toContain("lastSession: seedHit?.sets ?? null");
    // KILL THE GREY SUBTEXT (Dave 2026-09-10): the header was one grey
    // run-on -- every set from last time, the date, then the best -- so the
    // number that matters mid-lift was the last thing on a wrapped line. Same
    // three facts, three chips, best leading in the ramp's ink.
    // AMENDED 2026-09-26 (workout logging): cased by the whole rule.
    // AMENDED 24 December 2026: one line under the name says last time, whole. The best is on Exercise History and on the set that beats it.
    expect(s).toContain("`Last Time ${setsLine(lastHit.fx, lastHit.sets)}`");
    expect(s).toContain("isSessionPR(history, ex, ex.kind,");
    // AMENDED 2026-09-26 (workout logging, Dave: only the red button logs):
    // Match puts last time's numbers IN THE FIELDS, and the bar writes them.
    // AMENDED 2026-09-29: and lands the card on the Work side (warm: false),
    // since last time's numbers are working sets.
    // AMENDED 2026-10-17 (Logging Standard rule 8): the draft's one writer is
    // putDraft, which also stores it so a kill loses nothing.
    expect(s).toContain("putDraft({ ...fieldsOf(entryFrom(nowLast)), warm: false })");
    expect(s, "Match no longer writes a set on its own").not.toContain("onLog(entryFrom(");
  });

  it("the exercise sheet shows the same per-position reference while planning", () => {
    const s = src("ExerciseSheet.tsx");
    expect(s).toContain("lastSessionFor(history, { name: name.trim(), exerciseKey }, kind)");
    expect(s).toContain("lastFor={lastHit");
  });

  it("the switch honors Settings and defaults on", () => {
    expect(src("SessionScreen.tsx")).toContain("readGymSettings().showLast");
    expect(src("ExerciseSheet.tsx")).toContain("readGymSettings().showLast");
    expect(src("settings.ts")).toContain("showLast: true");
  });

  it("the strip renders the reference on chips and ghosts, as a fact with an edge", () => {
    const s = src("SetStrip.tsx");
    // It WAS .conn-meta, which on a set chip put the one thing a lifter is
    // actually looking for mid-set (what they did last time) in the faintest
    // ink on the row. It is a chip now, in the reading hue, with "Last" as
    // the quiet half (Dave 2026-09-10).
    // 2026-09-14: Last rides the kicker line, at its right end, so a set is two lines.
    expect(s).toMatch(/{last && <span className="se-chip se-chip-last">/);
    expect(s).not.toContain('className="r-k"');
    expect(s).toContain("set-last-act");
  });
});

describe("D7: the two live-log doors stamp, and nothing else invents stamps", () => {
  it("logSet and setLoggedSets carry the stamp; duplicates drop it", () => {
    const live = src("liveSession.ts");
    expect(live).toMatch(/logSet\([^)]*now: number = Date\.now\(\)/);
    expect(live).toMatch(/setLoggedSets\([^)]*now: number = Date\.now\(\)/);
    const strip = src("strip.ts");
    expect(strip).toContain("delete copy.at");
  });
});

// GYM-F-11 (2026-09-05): archiving your only program dropped you into the
// empty state, and the switcher (which holds the Archived shelf and its
// Restore) was reachable only from the Program row, which the empty state
// does not render. The way back was to create a throwaway program, restore
// the real one, then delete the throwaway.
describe("GYM-F-11: the archived shelf has a door from the empty state", () => {
  const flow = src("GymFlow.tsx");

  it("the no-program branch offers Restore an Archived Program when the shelf has anything on it", () => {
    expect(flow).toMatch(/allPrograms\.some\(\(p\) => p\.data\.archived\) && \(\s*<button className="btn btn-secondary" onClick=\{\(\) => setSwitcherOpen\(true\)\}>Restore an Archived Program<\/button>/);
  });

  it("the switcher itself renders outside the program branch, so that door actually opens", () => {
    // switcherEl sits in the shared tail with the sheets, not inside the
    // `program ? ... :` arms.
    expect(flow).toMatch(/\{doorPickEl\(\)\}\s*\{switcherEl\}/);
  });
});

// GYM-F-14 (2026-09-05): Back parks a session, it does not end it, but
// `reload` is also the resume path, so any program edit made from a parked
// session (a typo in the day's plan, a reorder, a pin) shoved the athlete
// straight back into the session the moment the write landed.
describe("GYM-F-14: a parked session stays parked", () => {
  const flow = src("GymFlow.tsx");

  it("reload skips the resume when the session was parked on purpose", () => {
    expect(flow).toMatch(/if \(!parkedRef\.current\) setLive\(readLive\(\)\)/);
  });

  it("Back parks rather than dropping the session on the floor", () => {
    expect(flow).toContain("onBack={parkSession}");
    // H-52 (Health Push B, 2026-09-12): the parked session is stamped with
    // when its clock stopped before the flag is set from it.
    expect(flow).toMatch(/const parkSession = \(\) => \{[^}]*parkedRef\.current = !!parked;/);
  });

  it("every door that opens a session clears the parked flag", () => {
    expect(flow).toMatch(/const enterSession = \(s: LiveSession \| null\) => \{\s*parkedRef\.current = false;/);
    // The resume paths all go through that one door, never a bare setLive.
    for (const door of [
      "enterSession(existing);\n      showToast({ message: \"Resumed your open workout\" });",
      "isStillActive(existing, todayISO())) { enterSession(existing); return; }",
    ]) expect(flow).toContain(door);
    expect(flow).not.toMatch(/\{ setLive\(existing\); return; \}/);
  });

  it("the parked session is one tap away on the program page", () => {
    expect(flow).toMatch(/\{parkedLive && \(/);
    // AMENDED 2026-09-17: the day's name now goes through workoutTitle on
    // the way to the screen (Dave: "all workout titles should be title cased
    // as well"). What this test is about -- that the parked session names
    // itself on the program page -- is unchanged.
    expect(flow).toContain("Resume {workoutTitle(parkedLive.dayName)}");
  });
});

// GYM-F-16 (2026-09-05): accepting a suggestion on a SWAPPED exercise
// rewrote the original lift's plan, because Swap keeps the original slot's
// exerciseId and acceptSuggestion trusted that id as a program identity.
describe("GYM-F-16: only the lift that is really in the plan moves the plan", () => {
  const flow = src("GymFlow.tsx");

  it("acceptSuggestion checks identity, not just the slot id", () => {
    expect(flow).toContain("const was = entry ? programExerciseFor(entry, day) : undefined;");
    expect(flow).toContain("if (was) by.set(was.id, { was, sug: m.sug });");
    // The old guard trusted the slot id alone.
    expect(flow).not.toContain("!day.exercises.some((e) => e.id === ex.id)");
  });

  // 2026-10-17: the accept hands the session the way back (Logging Standard
  // rule 5) instead of raising a toast of its own; a lift not in the plan
  // hands back nothing, writes nothing, and the set's receipt then says only
  // what was logged. The receipt claims "Plan Moved" only when a restore came
  // back, so a swapped or added exercise is never told its plan moved.
  it("a swapped or added exercise moves nothing and hands back no restore, and the receipt does not claim a move", () => {
    expect(flow).toContain("if (by.size === 0) return null;");
    // AMENDED 24 December 2026: the receipt is the set's own line, and says so only when a restore came back.
    expect(src("SessionScreen.tsx")).toContain('...(undoAccept ? { note: "Plan Moved" } : {})');
  });
});

// GYM-F-27 (2026-09-05): "Also Did · Band Pull-Aparts · Done 4 times"
// flickered to "Done 5 times" a moment later, because the receipt opened
// before the reload that puts the just-finished workout into `workouts`.
// ReceiptSheet's own comment already claimed the opposite order.
describe("GYM-F-27: the receipt counts the session it is the receipt for", () => {
  // H-30 (Health Push B, 2026-09-12): the receipt now opens BEFORE the
  // session is written, so Keep Training can hand it back untouched. The
  // count stays right the other way round: the sheet is handed the list
  // WITH the pending session in it, never one behind.
  it("the receipt is handed the pending session, so its counts are not one behind", () => {
    const flow = src("GymFlow.tsx");
    expect(flow).toMatch(/workouts=\{finishing\.current \? \[\.\.\.workouts, \{ id: "pending", data: finishing\.current\.data \} as Workout\] : workouts\}/);
    // and nothing is written until Done
    expect(flow).toMatch(/const commitFinish = async \(note\?: string\) => \{[\s\S]*?queueFinished\(data\);/);
    // Part 3 wave 4: finish takes an options argument (the already-saved-
    // elsewhere check); the rule that nothing is queued before the receipt
    // opens is what this holds.
    expect(flow).toMatch(/const finish = async \([^)]*\) => \{(?:(?!queueFinished)[\s\S])*setReceipt\(\{ receipt: \{ \.\.\.r, goalHits \}/);
  });

  it("the sheet still reads the count out of the reloaded list", () => {
    expect(src("ReceiptSheet.tsx")).toContain("doneCount(workouts, name)");
  });
});

// GYM-F-30 (2026-09-05): History closed itself on the way into a lift, so
// Back from the lift detail landed on the program page instead of the list
// the athlete came from.
describe("GYM-F-30: Back from a lift returns to History", () => {
  const flow = src("GymFlow.tsx");

  it("opening a lift leaves History open underneath", () => {
    expect(flow).toContain("onOpenLift={(row) => setLiftDetailFor(row)}");
    expect(flow).not.toContain("onOpenLift={(row) => { setHistoryOpen(false); setLiftDetailFor(row); }}");
  });

  it("the lift branch is checked before the History branch, so it renders on top", () => {
    // Health Push E (H-32): the History branch also yields to an open
    // workout, so its guard reads historyOpen && !viewWorkout now.
    expect(flow.indexOf("if (historyOpen && !viewWorkout) {")).toBeGreaterThan(-1);
    expect(flow.indexOf("if (liftDetailFor) {")).toBeLessThan(flow.indexOf("if (historyOpen && !viewWorkout) {"));
  });

  // UP-ATH-21 (2026-09-06): Your Lifts is the second list a lift opens FROM,
  // so it stacks the same way and the depth rule names both.
  it("the two of them stacked are two levels deep, not one", () => {
    expect(flow).toMatch(/\(historyOpen \|\| libraryOpen\) && liftDetailFor\s*\n\s*\? 2/);
  });
});

// GYM-F-17 (2026-09-05, fork option A): Upload a Program merged the uploaded
// sheet into the ACTIVE program and took its name along with it, with no
// confirm and no undo, and had no entry point at all once a program went
// multi-week.
describe("GYM-F-17: an uploaded program is a program", () => {
  const flow = src("GymFlow.tsx");

  it("the upload always creates, and never writes over the active program", () => {
    expect(flow).toMatch(/newId = await svc\.createProgram\(\{ name: p\.name, weeks: p\.weeks \}\)/);
    expect(flow).not.toContain("weeks: [...program.data.weeks, ...p.weeks]");
  });

  it("the toast offers the switch rather than performing it", () => {
    expect(flow).toContain('actionLabel: "Switch to It"');
  });

  // AMENDED 2026-09-16: it was two doors, one per layout, and the polish
  // handoff ("Move Upload a Program and Add a Week into Manage") made it one
  // door that both layouts open. The law is about REACHABILITY -- a second
  // coach's sheet must have an entry point whatever shape the program is in
  // -- so it reads the head action both layouts render and the sheet behind
  // it, rather than counting rows in a card.
  it("the upload door is reachable from both layouts", () => {
    // AMENDED 2026-09-26 (pass-off item 10): Manage is the 34px head
    // capsule ("see-all pill-action"), the same form Reorder wears beside it.
    const heads = flow.match(/<button className="see-all pill-action" onClick=\{\(\) => setManageOpen\(true\)\}>Manage<\/button>/g) ?? [];
    expect(heads.length, "one in the Days head, one in the Weeks head").toBe(2);
    expect(flow).toMatch(/label: "Upload a Program", onClick: \(\) => setUploadOpen\(true\)/);
  });
});

// GYM-F-26 (2026-09-05, fork option A): long-press was the ONLY door to
// Duplicate, Move, Copy, Pair, Archive and Restore, nothing hinted it
// existed, and useLongPress has no key path at all, so VoiceOver and keyboard
// users could not reach any of them. An archived row was even announced as a
// button that did nothing on activate.
describe("GYM-F-26: every row menu has a visible door", () => {
  const flow = src("GymFlow.tsx");

  it("one button component, a real <button>, so Enter and Space are free", () => {
    // It moved to shared/RowMenuButton.tsx on 2026-09-16, when All Data needed
    // the same door (its Delete came off the row and went behind the row's
    // options, per the health polish handoff). ONE version of it, which is
    // what section 0 asks: this reads the shared file and the next test
    // proves GymFlow still mounts it on all four rows.
    const btn = readFileSync(join(__dirname, "..", "shared", "RowMenuButton.tsx"), "utf8");
    expect(btn).toMatch(/function RowMenuButton\(\{ onMenu, what \}/);
    expect(btn).toMatch(/aria-label=\{`More Actions for \$\{what\}`\}/);
    expect(btn, "a real button, not a div").toMatch(/<button/);
    expect(flow, "and GymFlow reads that one rather than keeping a copy")
      .toMatch(/import RowMenuButton from "\.\.\/shared\/RowMenuButton"/);
  });

  // AMENDED 2026-10-16 (Dave's approved board, screen 2): the exercise row ends in a chevron, as every row on the
  // board does; its menu stays the long-press and the moves it held are on the exercise sheet the row opens.
  it("it is on the day, program and archived-program rows alike", () => {
    const uses = flow.match(/<RowMenuButton onMenu=\{onMenu\}/g) ?? [];
    expect(uses.length).toBe(3);
  });

  it("the archived row no longer claims to be a button it cannot honour", () => {
    expect(flow).not.toMatch(/<div className="row" role="button" tabIndex=\{0\} \{\.\.\.hold\}>/);
  });

  // ONE TRAILING CONTROL (2026-09-16, Dave's Push Day 1 screenshot, "grey
  // subtext all over the place, ect"). GYM-F-26 put a visible menu button on
  // four rows; two of them kept the chevron beside it, which is the arity
  // rule's two and says the same thing twice -- the row opens on tap like
  // every .row-press row in the app, and the chevron is the decoration of
  // that while the menu is a real door. The program rows have carried the
  // menu alone since GYM-F-26; this is the rest of the file agreeing.
  it("a row with a menu button does not also wear a chevron", () => {
    for (const row of ["DayRow", "ProgramRow", "ProgramRowStatic"]) {
      const body = new RegExp(`function ${row}\\(([\\s\\S]*?)\\n\\}\\n`).exec(flow)?.[1] ?? "";
      expect(body, `${row} must exist`).toBeTruthy();
      expect(body, `${row} carries both a menu and a chevron`).not.toMatch(/\{CHEV\}/);
      expect(body, `${row} must keep its menu`).toMatch(/<RowMenuButton/);
    }
  });

  // AND LAST TIME IS NOT ON THE ROW (the same screenshot; the polish handoff:
  // "take the trailing Last: 185 lb x 3 off the exercise row"). The meta line
  // was the plan, then the rest, then last time, three clauses in one grey
  // joined by middots, and the first of them is the row's own value. Last
  // time keeps the two homes that are about last time: the lift's own page,
  // and the session header the moment the lift comes up, where it is a chip.
  // AMENDED 2026-09-16 (Dave: "the titles of exercise, it looks the same as
  // what's under it. So it just all blends together and you can't read
  // anything. There's no hierarchy"). The line was .conn-meta -- 15px at the
  // body weight in the secondary ink -- under a .conn-name that was 17px at
  // the SAME weight. Two pixels and one step of grey apart. The law's job is
  // unchanged (nothing but the plan and its rest belongs on this row); what
  // moved is WHERE: into the bounded value slot every other list in this app
  // puts its counts in, so the eye lands on the name first.
  it("and the exercise row carries the plan as a value, not as a line under its name", () => {
    const body = /function ExerciseRow\(([\s\S]*?)\n\}\n/.exec(flow)![1]!;
    const rendered = body.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rendered, "last time stays off this row").not.toMatch(/Last:/);
    expect(rendered, "and so does any grey line under the title").not.toMatch(/className="conn-meta"/);
    // AMENDED hours later the same day (Dave, on the Exercises page: "This
    // looks good. But it's not consistent throughout"). The plan is still the
    // row's value in its own slot; what changed is the slot -- .facts, which
    // is the house contract every other list already obeyed, instead of the
    // filled capsule the gym had invented for the same job.
    expect(rendered).toMatch(/<div className="facts"/);
    // AMENDED 2026-09-16: the count leads the line and the noun wears the
    // quiet ink, so the chip is drawn from parts instead of one string. The
    // string survives as the label a screen reader speaks.
    // AMENDED 2026-10-16 (Dave's approved board, screen 2): the prescription is the row's grey line, "3 Sets · 275 Lb × 5",
    // the count and the target as two facts with the CSS's dot between them; never teal.
    expect(rendered).toMatch(/<div className="facts" aria-label=\{planChipText\(exercise\)\}>/);
    expect(rendered).toMatch(/<span className="fact">\{lineCase\(`\$\{plan\.count\} \$\{plan\.noun\}`\)\}<\/span>/);
    expect(rendered).toMatch(/\{plan\.target && <span className="fact">\{lineCase\(plan\.target\)\}<\/span>\}/);
    // AMENDED 2026-09-26 (§AK, sweep #265/#619, settled by the lead): the
    // athlete's quoted note is the row's one grey, so the rest cannot be a
    // second plain grey run. "1:30 rest" is a length with no state that
    // cannot be tapped, so it is a white <b> inside its fact -- not small
    // caps (.fact.date is for a neutral date or time of day), and not grey.
    expect(rendered, "rest is its own fact, only when there is one, and a white length")
      // Casing sweep 1 (2026-09-26): Title Case by the whole rule (§H2), units spelled "Min".
      .toMatch(/exercise\.restSec \? <span className="fact"><b>\{`\$\{mmss\(exercise\.restSec\)\} Rest`\}<\/b><\/span> : null/);
    expect(rendered, "and never the small-caps date primitive").not.toMatch(/className="fact date">\{`\$\{mmss/);
    expect(rendered, "and no capsule stands in for a value here")
      .not.toMatch(/se-chip/);
    // The Settings toggle keeps every home that is about last time.
    expect(src("SessionScreen.tsx"), "the session header still obeys it")
      .toMatch(/const showLast = readGymSettings\(\)\.showLast/);
  });

  it("the exercise sheet's suggestion rows answer the keyboard too", () => {
    expect(src("ExerciseSheet.tsx")).toMatch(/onKeyDown=\{\(e\) => \{ if \(e\.key === "Enter" \|\| e\.key === " "\) \{ e\.preventDefault\(\); pickSuggestion\(s\); \} \}\}/);
  });
});

// BROWSER-F-11 (2026-09-05, fork option A): with fourteen logged workouts in
// the store, Training showed only "No Program Yet" while the Health page above
// it said "Last session Push Day · Aug 28". Recent and the History pill lived
// inside the `program` branch; creating any program, even an empty one, made
// them appear. Your history is yours whether or not a program exists.
describe("BROWSER-F-11: history does not need a program", () => {
  const flow = src("GymFlow.tsx");

  it("Recent and History render outside both branches", () => {
    const i = flow.indexOf("{recent.length > 0 && (");
    const branchEnd = flow.indexOf('        {!program ? (');
    expect(i).toBeGreaterThan(branchEnd);
    // the block that closes the program branch comes BEFORE the Recent block
    expect(flow.lastIndexOf("          </>\n        )}\n", i)).toBeGreaterThan(branchEnd);
    // The label is "View History" since the health polish pass (2026-09-16):
    // the head action lost its capsule and says the verb, because a pill in
    // this app means a verb that acts on its own row and this one navigates.
    // What this law is actually about is the PLACEMENT above, not the words;
    // the door is matched here only so a rename cannot quietly delete it.
    expect(flow).toMatch(/setHistoryOpen\(true\)\}>View History<\/button>/);
  });

  it("the empty state goes compact once there is history under it", () => {
    expect(flow).toContain('className={"empty-state" + (recent.length > 0 ? " empty-compact" : "")}');
  });
});
