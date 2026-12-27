// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { renderHook, waitFor } from "@testing-library/react";
import { NotesProvider, useGym } from "../data/NotesProvider";
import { useOptionalAIContext, todayISO } from "../ai/useAIContext";
import { useElsewhere } from "../chat/useElsewhere";
import { fullPack, identityPack, voicePack } from "../ai/context";
import { computeSeal, sealLines } from "../review/seal";
import { evidenceText } from "../brain/explainInsight";
import { backOffSignal, estimateEvidence, hardSetEvidence, hardSetRows, muscleMapFromProgram } from "../gym/insights";
import { liftSessions } from "../gym/chartData";
import { trainingLines } from "../gym/trainingContext";
import { coachInstructions, readCoach } from "../gym/coach";
import type { Program, ProgramData, SetEntry, Workout, WorkoutData } from "../gym/types";

// A WORKOUT NOTE NEVER REACHES THE AI (2026-12-22). What he writes about a session, or about a lift, is his. The AI is told that he trained,
// when, and for how long, and is handed counts. Two halves: a real session with marked notes goes through every path from the gym to a prompt,
// and a roster of the files that read workouts, so a new reader fails here until somebody has traced it.

const MARK = "zq-private-note";
const day = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const sets = (i: number): SetEntry[] => [1, 2, 3].map((n) => ({ id: `s${i}-${n}`, weight: 185 + i, reps: 8, moved: "grind" } as SetEntry));
const session = (i: number): WorkoutData => {
  const at = Date.now() - i * 5 * 86_400_000;
  return {
    programId: "p", dayId: "d", dayName: "Push Day", date: day(i * 5), startedAt: at - 3_600_000, endedAt: at, note: `${MARK} session`,
    exercises: [{ exerciseId: "bench", name: "Bench Press", kind: "weight_reps", sets: sets(i), note: `${MARK} lift` } as WorkoutData["exercises"][number]],
  };
};
const program: ProgramData = {
  name: "Strength", createdAt: 1,
  weeks: [{ label: "Week 1", days: [{ id: "d", name: "Push Day", exercises: [{ id: "bench", name: "Bench Press", kind: "weight_reps", sets: sets(0), note: `${MARK} plan`, muscleGroup: "chest" }] }] }],
} as unknown as ProgramData;

describe("a workout note never reaches the AI", () => {
  it("the context every AI feature is given has the session and not one word of its notes", async () => {
    const { result } = renderHook(() => ({ gym: useGym(), gather: useOptionalAIContext() }), {
      wrapper: ({ children }) => <NotesProvider userId="u-workout-notes">{children}</NotesProvider>,
    });
    await result.current.gym.createProgram(program);
    for (let i = 0; i < 12; i++) await result.current.gym.saveWorkout(session(i));
    expect(JSON.stringify(await result.current.gym.listWorkouts())).toContain(MARK); // the notes are really there to leak
    await waitFor(async () => {
      const ctx = (await result.current.gather())!;
      const all = [JSON.stringify(ctx), fullPack(ctx), identityPack(ctx), voicePack(ctx)].join("\n");
      expect(all).toContain("Last workout: Push Day");
      expect(all).not.toContain(MARK);
    });
  });

  // THE CONVERSATION'S OWN READ OF HIS WORKOUTS (26 December 2026): "when did I last train legs?" is a day and a name.
  it("nor does what the conversation reads of his workouts", async () => {
    const { result } = renderHook(() => ({ gym: useGym(), read: useElsewhere(null, { available: false, complete: async () => "" }) }), {
      wrapper: ({ children }) => <NotesProvider userId="u-workout-notes-chat">{children}</NotesProvider>,
    });
    for (let i = 0; i < 3; i++) await result.current.gym.saveWorkout(session(i));
    const seen = await result.current.read({ history: [], prior: null } as never).workouts!();
    expect(seen).toHaveLength(3); expect(Object.keys(seen![0]!).sort()).toEqual(["date", "title"]);
    expect(JSON.stringify(seen)).not.toContain(MARK);
  });

  it("nor do the training lines, or the evidence Explain hands over", () => {
    const workouts = Array.from({ length: 12 }, (_, i) => ({ id: `w${i}`, data: session(i) })) as Workout[];
    const prog = { id: "p", data: program } as Program;
    const lines = trainingLines({ program: prog, workouts, today: todayISO(), dow: new Date().getDay(), rack: { bar: 45, plates: [45, 25, 10, 5, 2.5] } as never });
    expect(lines.length).toBeGreaterThan(0);
    const back = backOffSignal(workouts);
    expect(back).not.toBeNull();
    const rows = hardSetRows(workouts, muscleMapFromProgram(prog));
    const evidence = [back!.evidence, hardSetEvidence(rows), estimateEvidence(liftSessions(workouts, { name: "Bench Press" }, "weight_reps"))];
    expect(lines.join("\n") + evidence.map(evidenceText).join("\n")).not.toContain(MARK);
  });

  // THE COACH CHAT AND THE SESSION SUMMARY'S READINGS (24 December 2026): the log goes to the model as names, numbers and days, and no note.
  it("nor does the coach's log, its instructions, or an answer it reads from the log", () => {
    const workouts = Array.from({ length: 12 }, (_, i) => ({ id: `w${i}`, data: session(i) })) as Workout[];
    const scene = readCoach([{ id: "p", data: program } as Program], workouts, todayISO());
    const pack = scene.pack("w3");
    expect(pack).toContain('"Bench Press"');
    const answers = ["how was my last workout?", "what's next?", "how is my bench doing?", "how was my week?", "am I stuck on anything?"].map((q) => scene.answer(q, { here: true }));
    expect(answers.every(Boolean)).toBe(true);
    expect(coachInstructions(pack) + JSON.stringify(answers)).not.toContain(MARK);
  });

  it("nor does the month's seal, the record or its line", () => {
    const month = day(0).slice(0, 7);
    const workouts = [{ id: "w", data: session(0) }] as Workout[];
    const data = computeSeal(month, { rows: [], workouts, goals: [], sealedAt: Date.now() });
    const line = sealLines([{ id: "m", data }]).join("\n");
    expect(line).toContain("workouts 1");
    expect(JSON.stringify(data) + line).not.toContain(MARK);
  });
});

const SRC = join(process.cwd(), "src");
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
const sources = files(SRC).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.includes(`${sep}bench${sep}`));
const rel = (f: string) => f.slice(SRC.length + 1).split(sep).join("/");

describe("the roster: who may read workouts, and who in the gym may call the AI", () => {
  // Traced one by one on 2026-12-22. Adding a name here means its reads have been followed to every prompt it can build.
  it("no new file outside the gym reads workouts", () => {
    const readers = sources.filter((f) => !rel(f).startsWith("gym/") && /\.(listWorkouts|getWorkout)\(/.test(readFileSync(f, "utf8"))).map(rel).sort();
    expect(readers).toEqual([
      "ai/useAIContext.ts", "bigger/BiggerPictureFlow.tsx", "brain/CategoryDetail.tsx", "capture/QuickCapture.tsx", "capture/logSpokenSet.ts", "chat/useElsewhere.ts",
      "notes/pages/PageScreen.tsx", "review/InsightsFlow.tsx", "review/ReportPage.tsx", "review/seal.ts", "today/TodayFlow.tsx",
    ]);
  });
  it("the one AI call inside the gym is the program he hands it to read", () => {
    const callers = sources.filter((f) => rel(f).startsWith("gym/") && /\bai\.complete(Turn)?\(/.test(readFileSync(f, "utf8"))).map(rel);
    expect(callers).toEqual(["gym/UploadFlow.tsx"]);
  });
});
