import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// ONE PRIVATE ITEM, ONE TIME, ON HIS YES (fine:96; ai/sendOnce.ts). The gate is only worth something if no AI action on one record can
// be written around it, so this holds the roster: every file outside the conversation that calls the AI client is named here, on one
// side or the other. A file that sends ONE record of his on a tap must ask the gate before each call. A file on the other side says, in
// its own line, why no single record in an area is behind its call. A new file that calls the AI and is on neither list fails here, and
// the person adding it has to decide which it is.
//
// The conversation's own files (src/chat) are not walked: they are the chat's, and what they owe this gate is written in
// docs/catalog/builders/B.md, "Handed to the chat brain seat".
const SRC = join(process.cwd(), "src");
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
const CALLS = /\.complete(?:Turn)?\(/;

/** An AI action he taps on one record. Each call in it comes after `sendThisOnce(`. */
const ONE_RECORD: Record<string, string> = {
  "tasks/taskMoves.ts": "Break It Down, on one task",
  "tasks/TasksFlow.tsx": "First Step, on one task",
  "bigger/BiggerPictureFlow.tsx": "First Step, on one project (twice: the one that stalled, the one he has open)",
  "notes/aiActions.ts": "Shorten, Sections, Checklist and the rest, on one note",
  "people/MessageDraftSheet.tsx": "a draft to one contact, about one record",
  "people/PeopleFlow.tsx": "Check In, to one contact",
  "brain/CategoryDetail.tsx": "the nudge, to one contact",
};
/** Nobody tapped it, so there is nobody to ask: a private record is not read at all (`keptFromAI(`). */
const NEVER_ASKED: Record<string, string> = {
  "notes/jarvisFound.ts": "what the app finds in a note, behind the editor",
};
/** Not an action on one record that sits in an area. */
const NOT_ONE_RECORD: Record<string, string> = {
  "brain/docs/BrainDocPage.tsx": "a picture he hands over in the moment",
  "brain/explainInsight.ts": "numbers counted across his records, never one item; the Health switch on What It Sees governs it",
  "email/EmailFlow.tsx": "a mail thread carries no area",
  "messages/DeckFlow.tsx": "a mail thread carries no area",
  "messages/MessagesFlow.tsx": "a mail thread carries no area",
  "messages/evidence.ts": "a mail thread carries no area",
  "messages/inboxRefresh.ts": "a mail thread carries no area",
  "messages/saidWhat.ts": "a mail thread carries no area",
  "messages/sendPump.ts": "a mail thread carries no area",
  "messages/snapshotRefresh.ts": "a mail thread carries no area",
  "messages/sweepRun.ts": "a mail thread carries no area",
  "messages/threadBrief.ts": "a mail thread carries no area",
  "gym/UploadFlow.tsx": "a program he hands it to read",
  "health/screens/SeasonFeedScreen.tsx": "a message or picture he hands over in the moment",
  "life/SyllabusUploadFlow.tsx": "a file he hands it to read",
  "money/receiptRead.ts": "a picture of a receipt he hands over",
  "onboarding/OnboardingFlow.tsx": "the first mail sweep, no record of his",
  "paste/smartPaste.ts": "words he typed or pasted just now, not yet a record",
  "schedule/planDayAI.ts": "a whole day; what is private is given a slot and never named (ai/whatItSees.unnamed)",
  "schedule/screens/ScheduleUploadFlow.tsx": "a file he hands it to read",
  "today/TodayFlow.tsx": "a mail card's draft; its Break It Down goes through tasks/taskMoves.ts",
  "today/TodaySuggestions.tsx": "lists, with everything private left out (ai/whatItSees.forAI)",
};

/** Every call to the AI in `src`, with whether one of `words` stands in the lines just above it. Pure, so a planted fault can be read. */
function ungated(src: string, word: string, reach = 30): number[] {
  const lines = src.split("\n");
  return lines.flatMap((l, i) => (CALLS.test(l) && !lines.slice(Math.max(0, i - reach), i + 1).some((x) => x.includes(word)) ? [i + 1] : []));
}

describe("an AI action on one record asks the one gate first (fine:96)", () => {
  const all = files(SRC).filter((p) => /\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p)).map((p) => relative(SRC, p).split("\\").join("/"));
  const callers = all.filter((p) => !p.startsWith("chat/") && !p.startsWith("bench/") && p !== "ai/AIService.ts" && CALLS.test(readFileSync(join(SRC, p), "utf8")));
  const named = { ...ONE_RECORD, ...NEVER_ASKED, ...NOT_ONE_RECORD };

  it("every file outside the conversation that calls the AI is on the roster, with its reason", () => {
    expect(callers.filter((p) => !(p in named))).toEqual([]);
    for (const why of Object.values(named)) expect(why.length).toBeGreaterThan(10);
  });
  it("and the roster names no file that no longer calls it", () => {
    expect(Object.keys(named).filter((p) => !callers.includes(p))).toEqual([]);
  });
  it("each call in a one-record file comes after the gate", () => {
    for (const p of Object.keys(ONE_RECORD)) expect({ file: p, calls: ungated(readFileSync(join(SRC, p), "utf8"), "sendThisOnce(") }).toEqual({ file: p, calls: [] });
  });
  it("a call nobody tapped leaves a private record unread, and is never asked about", () => {
    for (const p of Object.keys(NEVER_ASKED)) {
      const src = readFileSync(join(SRC, p), "utf8");
      expect({ file: p, calls: ungated(src, "keptFromAI(") }).toEqual({ file: p, calls: [] });
      expect(src).not.toContain("sendThisOnce(");
    }
  });
  it("a planted call with no gate above it is caught, so the silence above means something", () => {
    const planted = ["const f = async () => {", "  const p = prompt();", "  return ai.complete([{ role: \"user\", content: p }], sys);", "};"].join("\n");
    expect(ungated(planted, "sendThisOnce(")).toEqual([3]);
    expect(ungated(["if (!(await sendThisOnce(task.data))) return;", planted].join("\n"), "sendThisOnce(")).toEqual([]);
  });
  it("Ask HAiGEN About This names a record to the conversation only through the gate", () => {
    const line = readFileSync(join(SRC, "core/RecordSheet.tsx"), "utf8").split("\n").find((l) => l.includes("\"Ask HAiGEN About This\"") && l.includes("askAbout("));
    expect(line).toBeTruthy();
    expect(line!.indexOf("sendThisOnce(")).toBeGreaterThan(-1);
    expect(line!.indexOf("sendThisOnce(")).toBeLessThan(line!.indexOf("askAbout("));
  });
  it("the yes is held nowhere: the gate writes to no store", () => {
    const src = readFileSync(join(SRC, "ai/sendOnce.ts"), "utf8").split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
    expect(src).not.toMatch(/localStorage|sessionStorage|indexedDB|rememberPrivateAreas|\.update\(|\.create\(/);
  });
  it("a workout's notes are not offered the question: nothing in the gym asks the gate", () => {
    expect(all.filter((p) => p.startsWith("gym/") && readFileSync(join(SRC, p), "utf8").includes("sendThisOnce("))).toEqual([]);
  });
});
