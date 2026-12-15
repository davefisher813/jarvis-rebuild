import type { ProgramData, WorkoutData, WorkoutExercise, SetEntry, Exercise, ProgramDay } from "../gym/types";
import type { LiveSession } from "../gym/liveSession";

// THE CATALOG'S SEED (bench only, never shipped). One believable training block, written the way the real app writes it, so every live surface
// the catalog renders is drawn from the real stores and the real derivations (PRs, last time, the receipt), never from a picture of them.
// The names are invented. Nothing here is anyone's real record.

const DAY = 86_400_000;
let seq = 0;
const sid = () => `cs${++seq}`;

export function isoDaysAgo(n: number, from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const strip = (n: number, s: Omit<SetEntry, "id">): SetEntry[] => Array.from({ length: n }, () => ({ id: sid(), ...s }));

function ex(id: string, name: string, key: string, sets: SetEntry[], extra: Partial<Exercise> = {}): Exercise {
  return { id, name, kind: "weight_reps", unit: "lb", exerciseKey: key, sets, equipment: "barbell", restSec: 150, ...extra };
}

export const LOWER: ProgramDay = {
  id: "d-lower", name: "Lower A", pinDays: [0, 3],
  exercises: [
    ex("x-squat", "Back Squat", "ek-squat", strip(3, { w: 225, r: 5 }), { repRange: { low: 3, high: 5 }, ramp: true, note: "Belt On the Top Set" }),
    ex("x-rdl", "Romanian Deadlift", "ek-rdl", strip(3, { w: 185, r: 8 })),
    ex("x-split", "Bulgarian Split Squat", "ek-split", strip(3, { w: 40, r: 10 }), { equipment: "dumbbell", counted: "each_hand", sided: true, restSec: 90 }),
    ex("x-curl", "Leg Curl", "ek-curl", strip(3, { w: 90, r: 12 }), { equipment: "machine", restSec: 60 }),
  ],
};
export const UPPER: ProgramDay = {
  id: "d-upper", name: "Upper A", pinDays: [1, 4],
  exercises: [
    ex("x-bench", "Bench Press", "ek-bench", strip(3, { w: 185, r: 5 })),
    ex("x-row", "Barbell Row", "ek-row", strip(3, { w: 155, r: 8 })),
    ex("x-ohp", "Overhead Press", "ek-ohp", strip(3, { w: 105, r: 6 })),
    ex("x-pull", "Pull-Up", "ek-pull", strip(3, { r: 8 }), { kind: "reps", unit: undefined, equipment: undefined }),
  ],
};

export const PROGRAM: ProgramData = {
  name: "Strength Block",
  weeks: [{ id: "w1", label: "Week 1", days: [LOWER, UPPER] }],
};

function logged(e: Exercise, sets: Omit<SetEntry, "id">[], at: number): WorkoutExercise {
  return {
    exerciseId: e.id, name: e.name, kind: e.kind, unit: e.unit, exerciseKey: e.exerciseKey, equipment: e.equipment, counted: e.counted, sided: e.sided,
    plan: e.sets, sets: sets.map((s, i) => ({ id: sid(), at: at + i * 180_000, state: "reported" as const, ...s })),
  };
}

/** Six weeks of the block, Lower and Upper, the squat climbing five pounds a session. `missedLast` leaves the newest Lower day unlogged. */
export function history(programId: string, now = Date.now()): WorkoutData[] {
  const out: WorkoutData[] = [];
  for (let wk = 5; wk >= 0; wk--) {
    const squat = 200 + (5 - wk) * 5;
    const bench = 170 + (5 - wk) * 2.5;
    const lowerAgo = wk * 7 + 3;
    const upperAgo = wk * 7 + 2;
    const lAt = now - lowerAgo * DAY;
    out.push({
      programId, dayId: LOWER.id, dayName: LOWER.name, date: isoDaysAgo(lowerAgo), startedAt: lAt, endedAt: lAt + 58 * 60_000,
      exercises: [
        logged(LOWER.exercises[0]!, [{ w: squat, r: 5 }, { w: squat, r: 5 }, { w: squat, r: wk === 0 ? 4 : 5 }], lAt),
        logged(LOWER.exercises[1]!, [{ w: 185, r: 8 }, { w: 185, r: 8 }, { w: 185, r: 8 }], lAt + 15 * 60_000),
        logged(LOWER.exercises[2]!, [{ w: 40, r: 10 }, { w: 40, r: 10 }, { w: 40, r: 9 }], lAt + 30 * 60_000),
        logged(LOWER.exercises[3]!, [{ w: 90, r: 12 }, { w: 90, r: 12 }, { w: 90, r: 12 }], lAt + 45 * 60_000),
      ],
    });
    const uAt = now - upperAgo * DAY;
    out.push({
      programId, dayId: UPPER.id, dayName: UPPER.name, date: isoDaysAgo(upperAgo), startedAt: uAt, endedAt: uAt + 52 * 60_000,
      exercises: [
        logged(UPPER.exercises[0]!, [{ w: bench, r: 5 }, { w: bench, r: 5 }, { w: bench, r: 5 }], uAt),
        logged(UPPER.exercises[1]!, [{ w: 155, r: 8 }, { w: 155, r: 8 }, { w: 155, r: 7 }], uAt + 15 * 60_000),
        logged(UPPER.exercises[2]!, [{ w: 105, r: 6 }, { w: 105, r: 6 }, { w: 105, r: 5 }], uAt + 30 * 60_000),
        { ...logged(UPPER.exercises[3]!, [{ r: 8 }, { r: 8 }, { r: 7 }], uAt + 40 * 60_000), unit: undefined, equipment: undefined },
      ],
    });
  }
  return out;
}

/** A live Lower A, `done` sets into the squat (0 is the first set in front of them). */
export function liveLower(programId: string, done: number, now = Date.now()): LiveSession {
  const startedAt = now - (8 + done * 3) * 60_000;
  const squat = LOWER.exercises[0]!;
  const w = 230;
  const sets: SetEntry[] = Array.from({ length: done }, (_, i) => ({ id: sid(), w, r: 5, at: startedAt + (i + 1) * 180_000, state: "reported" as const }));
  return {
    programId, dayId: LOWER.id, dayName: LOWER.name, date: isoDaysAgo(0), startedAt, lastActivityAt: now, idx: 0,
    exercises: LOWER.exercises.map((e, i) => ({
      exerciseId: e.id, name: e.name, kind: e.kind, unit: e.unit, exerciseKey: e.exerciseKey, equipment: e.equipment, counted: e.counted, sided: e.sided,
      plan: i === 0 ? squat.sets.map((s) => ({ ...s, w })) : e.sets, sets: i === 0 ? sets : [],
    })),
  };
}
