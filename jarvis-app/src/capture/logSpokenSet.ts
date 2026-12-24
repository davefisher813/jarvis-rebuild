import type { GymService } from "../gym/GymService";
import type { LibraryEntry } from "../gym/library";
import { composeLibrary, fallbackKey } from "../gym/library";
import { STARTER_EXERCISES, normalizeExerciseName } from "../gym/starterLibrary";
import { readLive, writeLive, logSet, setLoggedSets, isStillActive } from "../gym/liveSession";
import { newSetId } from "../gym/strip";
import type { SetEntry, WorkoutData, WorkoutExercise } from "../gym/types";
import type { SpokenSet } from "./spokenSet";

// WHERE A SPOKEN SET IS WRITTEN (the speech box, 2026-10-31). One event, one record (Logging Standard addendum 7).
//
//  1. A live session that has this lift on it: the set goes on that lift, exactly as a set logged on the Now card does.
//  2. Otherwise today's Quick Log: one workout per day that holds the sets said outside a session, so a set said at the
//     rack with no session open lands in training history (PRs, last time, the Exercises page) instead of in Notes.
//
// Every set is "reported" (said by him, not suggested). The result carries its own Undo, which puts the record back the
// way it was: the sets come off the lift, and a Quick Log this created is removed.

export const QUICK_LOG_DAY = "quick-log";

export interface SetLogged {
  where: "session" | "quick";
  name: string;
  undo: () => Promise<void>;
  /** Exactly which sets this call made, so a later correction finds them where they sit. Plain data: it holds no service, because the
   *  provider rebuilds every service on a token refresh and a kept one would write to a store nobody reads. */
  at: { idx?: number; workoutId?: string; ids: string[] };
}

const same = (a: string, b: string): boolean => normalizeExerciseName(a) === normalizeExerciseName(b);

type Was = { id: string; w?: number; r?: number };
const patched = (e: SetEntry, p: { w?: number; r?: number }): SetEntry => ({ ...e, ...(p.w !== undefined ? { w: p.w } : {}), ...(p.r !== undefined ? { r: p.r } : {}) });
const putBack = (e: SetEntry, was: Was): SetEntry => { const { w: _w, r: _r, ...rest } = e; return { ...rest, ...(was.w !== undefined ? { w: was.w } : {}), ...(was.r !== undefined ? { r: was.r } : {}) }; };
const wasOf = (sets: readonly SetEntry[], ids: readonly string[]): Was[] => sets.filter((e) => ids.includes(e.id)).map((e) => ({ id: e.id, ...(e.w !== undefined ? { w: e.w } : {}), ...(e.r !== undefined ? { r: e.r } : {}) }));

/** Rewrite the logged sets where they sit (live session or today's Quick Log) with the service that is current NOW. False when none of
 *  them is there any more. `change` answering null drops the set. Sets logged after them are never touched. */
async function rewrite(l: SetLogged, gym: GymService | null, change: (e: SetEntry) => SetEntry | null): Promise<Was[] | null> {
  const mine = (e: SetEntry) => l.at.ids.includes(e.id);
  const apply = (sets: SetEntry[]) => sets.flatMap((e) => { if (!mine(e)) return [e]; const n = change(e); return n ? [n] : []; });
  if (l.where === "session") {
    const cur = readLive();
    const ex = l.at.idx === undefined ? undefined : cur?.exercises[l.at.idx];
    if (!cur || !ex || !same(ex.name, l.name)) return null;
    const was = wasOf(ex.sets, l.at.ids);
    if (!was.length) return null;
    writeLive(setLoggedSets(cur, l.at.idx!, apply(ex.sets)));
    return was;
  }
  if (!gym || !l.at.workoutId) return null;
  const w = (await gym.listWorkouts()).find((x) => x.id === l.at.workoutId);
  const ex = w?.data.exercises.find((e) => same(e.name, l.name));
  if (!w || !ex) return null;
  const was = wasOf(ex.sets, l.at.ids);
  if (!was.length) return null;
  const exercises = w.data.exercises.map((e) => (e === ex ? { ...e, sets: apply(e.sets) } : e)).filter((e) => e.sets.length > 0);
  // The last set of a Quick Log taken back leaves no empty workout behind.
  const ok = exercises.length === 0 ? await gym.removeWorkout(w.id).then(() => true) : !!(await gym.updateWorkout(w.id, { exercises }));
  return ok ? was : null;
}

/** "ACTUALLY SIX" (10/10 item 23): change the weight or reps of exactly the sets that call logged, and hand back the way to put them
 *  as they were. Null when they are no longer there to change. */
export async function amendLogged(l: SetLogged, patch: { w?: number; r?: number }, gym: () => GymService | null): Promise<(() => Promise<void>) | null> {
  const was = await rewrite(l, gym(), (e) => patched(e, patch));
  if (!was) return null;
  return async () => { await rewrite(l, gym(), (e) => { const x = was.find((y) => y.id === e.id); return x ? putBack(e, x) : e; }); };
}
/** "Scratch that": those sets and no others. */
export async function removeLogged(l: SetLogged, gym: GymService | null): Promise<boolean> {
  return !!(await rewrite(l, gym, () => null));
}

function entries(s: SpokenSet): SetEntry[] {
  return Array.from({ length: s.sets }, () => ({
    id: newSetId(),
    ...(s.w !== undefined ? { w: s.w } : {}),
    ...(s.r !== undefined ? { r: s.r } : {}),
    ...(s.kind === "warmup" ? { warmup: true } : s.kind === "drop" ? { drop: true } : {}),
    state: "reported" as const,
  }));
}

export async function logSpokenSet(s: SpokenSet, opts: { gym: GymService | null; library: LibraryEntry[]; today: string; now?: number }): Promise<SetLogged | null> {
  // 1. The live session.
  const live = readLive();
  if (live && isStillActive(live, opts.today)) {
    const idx = live.exercises.findIndex((e) => !e.skipped && same(e.name, s.name));
    if (idx >= 0) {
      const before = live.exercises[idx]!.sets;
      let next = live;
      const made = entries(s);
      for (const set of made) next = logSet(next, idx, set);
      writeLive(next);
      return {
        where: "session",
        name: live.exercises[idx]!.name,
        undo: async () => { const cur = readLive(); if (cur) writeLive(setLoggedSets(cur, idx, before)); },
        at: { idx, ids: made.map((e) => e.id) },
      };
    }
  }
  // 2. Today's Quick Log.
  const gym = opts.gym;
  if (!gym) return null;
  const lib = opts.library.find((e) => same(e.name, s.name));
  const name = lib?.name ?? s.name;
  const now = opts.now ?? Date.now();
  const sets = entries(s);
  const workouts = await gym.listWorkouts();
  const quick = workouts.find((w) => w.data.date === opts.today && w.data.dayId === QUICK_LOG_DAY);
  const fresh = (): WorkoutExercise => ({
    exerciseId: lib?.exerciseKey ?? lib?.key ?? fallbackKey(name, "weight_reps"),
    name,
    kind: lib?.kind ?? "weight_reps",
    unit: lib?.unit ?? s.unit,
    sets,
    ...(lib?.exerciseKey ? { exerciseKey: lib.exerciseKey } : {}),
  });
  if (quick) {
    const prior = quick.data.exercises;
    const at = prior.findIndex((e) => same(e.name, name));
    const exercises = at >= 0
      ? prior.map((e, i) => (i === at ? { ...e, sets: [...e.sets, ...sets] } : e))
      : [...prior, fresh()];
    const ok = await gym.updateWorkout(quick.id, { exercises, endedAt: now });
    if (!ok) return null;
    return { where: "quick", name, undo: async () => { await gym.updateWorkout(quick.id, { exercises: prior, endedAt: quick.data.endedAt }); }, at: { workoutId: quick.id, ids: sets.map((e) => e.id) } };
  }
  const data: WorkoutData = {
    programId: "", dayId: QUICK_LOG_DAY, dayName: "Quick Log", date: opts.today,
    startedAt: now, endedAt: now, exercises: [fresh()],
  };
  const id = await gym.saveWorkout(data);
  if (!id) return null;
  return { where: "quick", name, undo: async () => { await gym.removeWorkout(id); }, at: { workoutId: id, ids: sets.map((e) => e.id) } };
}

// One reviewed workout goes to one destination in one write. Never split a
// report across the live workout and history, or undo unrelated later sets.
export async function logWorkoutRows(rows: import("../gym/spokenWorkout").SpokenRow[], gym:GymService, library:LibraryEntry[], today:string) {
  const live=readLive();
  const ids=new Set<string>();
  const additions=rows.map(row=>{
    const sets=entries({...row,known:true,w:row.load,r:row.reps,unit:row.unit==="kg"?"kg":"lb"});
    sets.forEach(s=>ids.add(s.id));
    return {row,sets};
  });
  const withoutAdded=(exercises:WorkoutExercise[])=>exercises.map(e=>({...e,sets:e.sets.filter(s=>!ids.has(s.id))}));
  if(live&&isStillActive(live,today)){
    let next=live;
    for(const {row,sets} of additions){
      const matches=live.exercises.flatMap((e,i)=>!e.skipped&&same(e.name,row.name)&&e.kind==="weight_reps"&&(e.unit??"lb")===row.unit?[i]:[]);
      if(matches.length!==1)return null;
      for(const set of sets)next=logSet(next,matches[0]!,set);
    }
    writeLive(next);
    return async()=>{
      const cur=readLive();
      if(cur?.startedAt===live.startedAt)writeLive({...cur,exercises:withoutAdded(cur.exercises)});
    };
  }
  const prior=(await gym.listWorkouts()).find(w=>w.data.dayId===QUICK_LOG_DAY&&w.data.date===today);
  const exercises=[...(prior?.data.exercises??[])];
  for(const {row,sets} of additions){
    const i=exercises.findIndex(e=>same(e.name,row.name));
    const old=exercises[i];
    if(old){
      if(old.kind!=="weight_reps"||(old.unit??"lb")!==row.unit)return null;
      exercises[i]={...old,sets:[...old.sets,...sets]};
    }else{
      const lib=library.find(e=>same(e.name,row.name));
      exercises.push({exerciseId:lib?.exerciseKey??lib?.key??fallbackKey(row.name,"weight_reps"),
        ...(lib?.exerciseKey?{exerciseKey:lib.exerciseKey}:{}),kind:"weight_reps",name:row.name,unit:row.unit,sets});
    }
  }
  const now=Date.now();
  const id=prior?prior.id:await gym.saveWorkout({programId:"",dayId:QUICK_LOG_DAY,dayName:"Quick Log",date:today,startedAt:now,endedAt:now,exercises});
  if(!id||prior&&!await gym.updateWorkout(id,{exercises,endedAt:now}))return null;
  return async()=>{
    const current=(await gym.listWorkouts()).find(w=>w.id===id);
    if(!current)return;
    const keep=withoutAdded(current.data.exercises).filter(e=>e.sets.length||prior?.data.exercises.some(old=>old.exerciseId===e.exerciseId));
    if(!prior&&!keep.length)await gym.removeWorkout(id);
    else await gym.updateWorkout(id,{exercises:keep,...(prior&&current.data.endedAt===now?{endedAt:prior.data.endedAt}:{})});
  };
}

/** WHAT A LINE IS READ AGAINST, WITHOUT ITS READER HOLDING A WORKOUT (laws/workoutNotes): the names he trains under and the heaviest
 *  he has logged for one, in pounds. A caller that also talks to the AI (the conversation) gets names and numbers from here and never
 *  a workout, so no note of his can ride along. */
export async function setScene(gym: GymService): Promise<{ library: LibraryEntry[]; names: string[]; heaviest: (name: string) => number }> {
  const [progs, works] = await Promise.all([gym.listPrograms().catch(() => []), gym.listWorkouts().catch(() => [])]);
  const library = composeLibrary(progs, works);
  const best = new Map<string, number>();
  for (const w of works) for (const ex of w.data.exercises) for (const e of ex.sets) {
    if (e.w === undefined || e.warmup) continue;
    const key = normalizeExerciseName(ex.name);
    best.set(key, Math.max(best.get(key) ?? 0, ex.unit === "kg" ? e.w * 2.2046 : e.w));
  }
  return { library, names: [...library.map((e) => e.name), ...STARTER_EXERCISES.map((e) => e.name)], heaviest: (name) => best.get(normalizeExerciseName(name)) ?? 0 };
}
