// MAKING THE APP'S OWN CHANGES (26 December 2026). The other half of execute.ts, and reached only through it: what the app read from his
// words and he said yes to, or may do at once under his own settings (chat/power.ts), is written here and nowhere else.
//
// The rules are execute.ts's. The record is read again just before it is touched and must still say what the card said. A write that is
// refused is no success. Each change hands back its receipt, the records it is about, and its Undo as data (undoSteps.ts), built from the
// record as it was at that moment. A change of several parts does what it can and says what it could not; `rest` is that remainder, exactly,
// so trying again never does a finished part twice.

import { linksBackWords, type LinksBack } from "../../shared/linksBack";
import type { NoteData, TaskData } from "../../notes/types";
import { linesIn } from "../../notes/docModel";
import type { EventData } from "../../schedule/types";
import type { PlannedSave, SavedEntity } from "../../paste/smartPaste";
import type { SetLogged } from "../../capture/logSpokenSet";
import type { SpokenSet } from "../../capture/spokenSet";
import { setWords } from "../../capture/spokenSet";
import { carriedFields } from "../../schedule/dayEdit";
import { fmtTime } from "../../schedule/calendar";
import { lineCase, titleCase } from "../../shared/casing";
import { weekdayShortDate } from "../../shared/dateFormat";
import { planLines, sameThings } from "../capturePlan";
import { slotWords, type Slot } from "../eventChange";
import type { RecordRef } from "./dispatcher";
import type { Executed } from "./execute";
import { DELETED_WORD, RESTORED_WORD, deletedNoun, eventFacts, sameEvent, sameTask, taskFacts, type AppChange, type DeletedOf, type RestoredOf } from "./changes";
import { EDIT_NOUN, editReceipt, fieldsOf, saysOf, type EditOf, type RecordSet } from "./edits";
import { isOther, otherSays, otherSubject, type OtherChange } from "./otherChanges";
import { writtenLine, type Written } from "./written";
import { fingerprint, playSteps, type StepKind, type UndoStep } from "./undoSteps";
import type { Kept, Lesson } from "../../rules/lesson";

type Logged = Pick<SetLogged, "where" | "name" | "at">;

/** Every write behind the app's own changes. Made in writeDeps.ts, the one place the tool layer touches a service. */
export interface OwnWrites {
  /** A record as it is now, or null. */
  read(of: StepKind, id: string): Promise<unknown>;
  /** A thing his words saved, as it is now. undefined for a kind that is not read back. */
  readSaved(s: SavedEntity): Promise<Written | null | undefined>;
  save(p: PlannedSave): Promise<{ saved: SavedEntity[]; /** The Brain has no room for it. */ full?: true; /** Why Money would not take it. */ note?: string }>;
  unsave(s: SavedEntity): Promise<void>;
  drop(of: StepKind, id: string): Promise<void>;
  put(of: "task" | "event", id: string, data: Record<string, unknown>): Promise<boolean>;
  fields(of: EditOf, id: string, data: Record<string, unknown>): Promise<boolean>;
  /** One thing set on a record, through the service's own write for it. `changed` is false when it was already so. */
  edit(of: EditOf, id: string, set: RecordSet): Promise<{ ok: boolean; changed: boolean; next?: string }>;
  /** The changes in otherChanges.ts. `was` is what stood there before; `no` says why it was not made. */
  other(c: OtherChange): Promise<{ id: string; was?: Record<string, unknown> | null } | { no: string }>;
  /** Back to what it was. "changed": somebody has changed it since, so it is left. */
  putOther(c: OtherChange, id: string, was: Record<string, unknown> | null): Promise<boolean | "changed">;
  /** One line of a note's list checked, or unchecked. False when no such line is there. */
  tick(id: string, line: string, done: boolean): Promise<boolean>;
  /** One line of a note said another way, taken out, or put back in (NotesService.rewordLine). False when no line reads that way any more. */
  reword(id: string, line: string, to: string, after?: string): Promise<boolean>;
  /** Lines on the end of a note; `make` starts one under this id first. The note's id, or null. */
  addLines(id: string, title: string, lines: string[], make: boolean): Promise<string | null>;
  cut(id: string, lines: string[]): Promise<boolean>;
  /** Deletes one thing by its id. What it was and what was filed under it, or null when it is gone already. */
  remove(of: DeletedOf, id: string): Promise<{ data: Record<string, unknown>; links: string[] } | null>;
  restore(of: DeletedOf, id: string, data: Record<string, unknown>, links: string[]): Promise<boolean>;
  /** One thing he deleted, out of the Trash (a note: out of its own Recently Deleted) and back where it was, under its own id. False: it is not there. */
  /** False: it is not in the Trash. Otherwise how many of its links came back with it, where that is known (data/trash.ts). */
  unTrash(of: RestoredOf, id: string): Promise<boolean | LinksBack>;
  /** The same thing deleted again, as its own page would delete it, so it is back in the Trash. */
  reTrash(of: RestoredOf, id: string): Promise<boolean>;
  moveEvent(id: string, was: Slot, to: Slot): Promise<boolean>;
  /** One day of a repeat on its own: the day comes off the series and a copy stands where it was moved to. Its id, or null with nothing changed. */
  moveOneDay(id: string, day: string, copy: { title: string; opts: Parameters<import("../../schedule/ScheduleService").ScheduleService["createEvent"]>[1] }, copyId?: string): Promise<string | null>;
  /** A repeat from one day on, at a new time. The id the days ahead belong to now, or null. */
  moveFrom(id: string, day: string, to: Slot): Promise<string | null>;
  skipDay(id: string, day: string): Promise<boolean>;
  /** A task under a project just made. */
  taskIn(title: string, projectId: string, area: string | undefined, id?: string): Promise<string | null>;
  /** An event comes back another way from one day on; the days gone stay as they were. The id the days ahead belong to now, or null. */
  repeatFrom(id: string, set: Extract<RecordSet, { act: "repeat" }>): Promise<string | null>;
  /** A repeat stops before this day; every one before it stays as it was. */
  endFrom(id: string, day: string): Promise<boolean>;
  track(c: Extract<AppChange, { kind: "track" }>): Promise<string | null>;
  /** What he told it. `remember` keeps one under its id and says which list took it; the rest read, reword and drop one. */
  remember(c: Extract<AppChange, { kind: "remember" }>): Promise<{ of: "strand" | "memory"; id: string } | null>;
  fact(of: "strand" | "memory", id: string): Promise<string | null>;
  setFact(of: "strand" | "memory", id: string, text: string): Promise<boolean>;
  dropFact(of: "strand" | "memory", id: string): Promise<void>;
  revoke(id: string): Promise<boolean>;
  unrevoke(id: string): Promise<boolean>;
  logSet(s: SpokenSet): Promise<Logged | null>;
  amendSet(l: Logged, patch: { w?: number; r?: number }): Promise<boolean>;
  removeSet(l: Logged): Promise<boolean>;
  /** The composer holds this now. Nothing is sent. */
  draft(d: { to: string; subject: string; body: string }): boolean;
  /** What a fix of his teaches, kept (rules/lesson.ts). Null: nothing was added. And taken back. */
  learn?(l: Lesson): Promise<Kept | null>;
  unlearn?(k: Kept, to: string): Promise<true | "changed">;
}

const failed = (message: string): Executed => ({ ok: false, message });
const OFFLINE = "Couldn't Save · Check Your Connection";
/** A look at the record that failed says nothing about the record. It is never called gone (undefined: not reached. null: it is not there). */
const NOT_REACHED = "Couldn\u2019t Reach It · Nothing Was Changed";
const seen = (own: OwnWrites, of: StepKind, id: string): Promise<unknown> => own.read(of, id).catch(() => undefined);
const at = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
const dayOf = (s: { date: string; start: string }) => slotWords(s).split(",").slice(0, 2).join(",");
const count = (n: number, one: string) => `${n} ${n === 1 ? one : one + "s"}`;
const ref = (kind: string, id: string, label: string): RecordRef => ({ kind, id, label });
/** A reminder is kept as a task and is never called one: the link under its receipt said Open Task (Dave's walk of 28 December 2026). */
const rings = (r: RecordRef, yes: boolean): RecordRef => (yes ? { ...r, as: "reminder" } : r);
/** What several saved things of one kind are called. */
const SEVERAL: Record<string, string> = { task: "Tasks", reminder: "Reminders", event: "Events", note: "Notes", person: "Contacts", decision: "Decisions" };

type Done = { receipt: string; toast: string; refs: RecordRef[]; steps: UndoStep[]; /** The line once it is undone. */ back: string; rest?: AppChange; written?: PlannedSave[]; unverified?: true };
const done = (own: OwnWrites, d: Done): Executed => ({
  ok: true, receipt: d.receipt, toast: d.toast, refs: d.refs, back: d.back,
  undo: async () => { await playSteps(d.steps, own); },
  ...(d.steps.length ? { kept: { kind: "steps" as const, steps: d.steps } } : {}),
  ...(d.rest ? { rest: d.rest } : {}),
  ...(d.written ? { written: d.written } : {}),
  ...(d.unverified ? { unverified: true } : {}),
});

export async function carryOut(c: AppChange, own: OwnWrites): Promise<Executed> {
  const r = await make(c, own);
  return r.ok && (c.kind === "save" || c.kind === "edit" || c.kind === "correct") && c.learn ? taught(c.learn, r, own) : r;
}

/** A FIX OF HIS STICKS (W8, 1 January 2027): once the change stands, what it teaches is his rule, said on the same receipt and taken back by the same Undo. A rule that could
 *  not be kept says nothing, and the change stands as it was made. */
export async function taught(learn: Lesson, r: Extract<Executed, { ok: true }>, own: OwnWrites): Promise<Executed> {
  const kept = await own.learn?.(learn).catch(() => null);
  if (!kept) return r;
  // A task the AI made keeps its own short way back; beside another step it is one of the steps.
  const was: UndoStep[] = r.kept?.kind === "steps" ? r.kept.steps : r.kept?.kind === "delete_task" ? [{ act: "drop", of: "task", id: r.kept.id, name: r.refs[0]?.label ?? "" }] : [];
  const steps: UndoStep[] = [...was, { act: "unlearn", name: learn.says, to: learn.to, kept }];
  return { ...r, receipt: `${r.receipt}\n${learn.says}`, undo: async () => { await playSteps(steps, own); }, kept: { kind: "steps", steps } };
}

async function make(c: AppChange, own: OwnWrites): Promise<Executed> {
  if (isOther(c)) return other(c, own);
  switch (c.kind) {
    case "save": return save(c, own);

    case "delete_tasks": {
      const gone: { id: string; data: TaskData }[] = [];
      let why = "";
      for (const t of c.tasks) {
        // Exactly what the card showed: one that changed while it waited is left where it is.
        const now = await seen(own, "task", t.id) as TaskData | null | undefined;
        if (now === undefined) { why = NOT_REACHED; continue; }
        if (!now) { why = "That task is gone · Nothing was changed"; continue; }
        if (!sameTask(taskFacts(now), t.was)) { why = "That task changed since this card was drawn · Nothing was changed"; continue; }
        try { await own.drop("task", t.id); gone.push({ id: t.id, data: now }); } catch { why = "Couldn't delete that · Nothing was deleted"; break; }
      }
      const one = c.tasks.length === 1, noun = deletedNoun(c);
      if (!gone.length) return failed(one ? why : "Couldn't delete them · Nothing was deleted");
      const left = c.tasks.length - gone.length;
      return done(own, {
        receipt: one ? `Deleted: ${gone[0]!.data.text}` : `Deleted ${count(gone.length, noun)}${left ? ` · ${left} Left · Changed or Not Reached` : ""}`,
        toast: one ? `Deleted: ${gone[0]!.data.text}` : `Deleted ${count(gone.length, noun)}`,
        refs: [],
        steps: gone.map((g) => ({ act: "put", of: "task", id: g.id, name: g.data.text, data: g.data as unknown as Record<string, unknown> })),
        back: one ? `Undone · Deleted: ${gone[0]!.data.text}` : `Undone · ${count(gone.length, noun)} Back`,
      });
    }

    case "move_event": {
      const now = await own.read("event", c.id) as EventData | null;
      if (!now) return failed("That Event Is Gone · Nothing Was Changed");
      // Already where he asked for it: this very move landed before (the app closed on it), or somebody made the same one. It is done.
      if (!c.scope && now.title === c.was.title && sameSlot(slotOf(now), c.to)) return moved(c, now, own);
      if (!sameEvent(eventFacts(now), c.was)) return failed("That Event Changed Since the Card · Nothing Was Changed");
      return c.scope === "one" ? moveOne(c, now, own) : c.scope === "all" ? moveAll(c, now, own) : move(c, now, own);
    }

    case "cancel_events": {
      const verb = c.verb === "delete" ? "Deleted" : "Cancelled";
      if (c.on && c.rest) {
        const ev = c.events[0]!, now = await own.read("event", ev.id) as EventData | null;
        if (!now) return failed("That Event Is Gone · Nothing Was Changed");
        if (!sameEvent(eventFacts(now), ev.was)) return failed("That Event Changed Since the Card · Nothing Was Changed");
        const whole = c.on <= now.date;
        if (whole) await own.drop("event", ev.id); else if (!await own.endFrom(ev.id, c.on)) return failed("Not Saved · Check the Event");
        return done(own, {
          receipt: lineCase(`${verb} Every ${now.title}`) + `\nFrom ${dayOf({ date: c.on, start: now.start })} On`, toast: lineCase(`${verb} Every ${now.title}`), refs: whole ? [] : [ref("event", ev.id, now.title)],
          steps: [whole ? { act: "put", of: "event", id: ev.id, name: now.title, data: { ...now } } : { act: "fields", of: "event", id: ev.id, name: now.title, data: { until: now.until ?? null }, ...(await v(own, "event", ev.id)) }],
          back: lineCase(`Undone, Every ${now.title} Is Back`),
        });
      }
      if (c.on) {
        const ev = c.events[0]!, now = await own.read("event", ev.id) as EventData | null;
        if (!now) return failed("That Event Is Gone · Nothing Was Changed");
        if (!sameEvent(eventFacts(now), ev.was)) return failed("That Event Changed Since the Card · Nothing Was Changed");
        if (!await own.skipDay(ev.id, c.on)) return failed("Not Saved · Check the Event");
        return done(own, {
          receipt: lineCase(`${verb} ${now.title}, ${dayOf({ date: c.on, start: now.start })}`) + "\nJust This One · The Rest Stay as They Were", toast: lineCase(`${verb} ${now.title}`), refs: [ref("event", ev.id, now.title)],
          steps: [{ act: "fields", of: "event", id: ev.id, name: now.title, data: { exdates: now.exdates ?? null }, ...(await v(own, "event", ev.id)) }],
          back: lineCase(`Undone, ${now.title} Is Back`),
        });
      }
      if (c.days) {
        const ev = c.events[0]!, now = await own.read("event", ev.id) as EventData | null;
        if (!now) return failed("That Event Is Gone · Nothing Was Changed");
        if (!sameEvent(eventFacts(now), ev.was)) return failed("That Event Changed Since the Card · Nothing Was Changed");
        const off: string[] = [];
        for (const day of c.days) if (await own.skipDay(ev.id, day).catch(() => false)) off.push(day); else break;
        if (!off.length) return failed("Not Saved · Check the Event");
        return done(own, {
          receipt: lineCase(`${verb} ${now.title} on ${count(off.length, "Day")}`) + `\n${off.length === 1 ? weekdayShortDate(off[0]!) : `${weekdayShortDate(off[0]!)} Through ${weekdayShortDate(off.at(-1)!)}`} · The Rest Stay as They Were` + (off.length < c.days.length ? `\n${count(c.days.length - off.length, "Day")} Not Reached` : ""), toast: lineCase(`${verb} ${now.title}`), refs: [ref("event", ev.id, now.title)],
          steps: [{ act: "fields", of: "event", id: ev.id, name: now.title, data: { exdates: now.exdates ?? null }, ...(await v(own, "event", ev.id)) }],
          back: lineCase(`Undone, ${now.title} Is Back`),
        });
      }
      const gone: { id: string; data: EventData }[] = [];
      let why = "Not Saved · Check the Event";
      for (const e of c.events) {
        const now = await seen(own, "event", e.id) as EventData | null | undefined;
        if (now === undefined) { why = NOT_REACHED; continue; }
        if (!now) { why = "That Event Is Gone · Nothing Was Changed"; continue; }
        if (!sameEvent(eventFacts(now), e.was)) { why = "That Event Changed Since the Card · Nothing Was Changed"; continue; }
        try { await own.drop("event", e.id); gone.push({ id: e.id, data: now }); } catch { break; }
      }
      const one = c.events.length === 1 && !c.stay;
      if (!gone.length) return failed(one ? why : "Couldn't cancel them · Nothing was cancelled");
      const left = c.events.length - gone.length;
      return done(own, {
        receipt: one ? lineCase(`${verb} ${gone[0]!.data.title}`)
          : [`${verb} ${count(gone.length, "Event")}`, left ? `${left} Left · Changed or Not Reached` : "", c.stay ? `${c.stay} That ${c.stay === 1 ? "Repeats Stays" : "Repeat Stay"}` : ""].filter(Boolean).join(" · "),
        toast: one ? lineCase(`${verb} ${gone[0]!.data.title}`) : `${verb} ${count(gone.length, "Event")}`, refs: [],
        steps: gone.map((g) => ({ act: "put", of: "event", id: g.id, name: g.data.title, data: g.data as unknown as Record<string, unknown> })),
        back: one ? lineCase(`Undone, ${gone[0]!.data.title} Is Back`) : `Undone · ${count(gone.length, "Event")} Back`,
      });
    }

    case "track": {
      const id = await own.track(c);
      if (!id) return failed("Couldn’t save that · Nothing is tracked");
      const of = c.side === "owed" ? "waiting" as const : "task" as const;
      return done(own, {
        receipt: c.watch ? `Watching for a Reply\n${c.who} · About ${c.watch}` : `Tracking: ${c.title}\n${c.side === "owed" ? `Waiting on ${c.who}` : `You owe ${c.who}`}${c.due ? " · Due " + weekdayShortDate(c.due) : ""}`,
        toast: c.watch ? "Watching for a Reply" : "Tracking It", refs: [ref(of, id, c.title)],
        steps: [{ act: "drop", of, id, name: c.title, ...(await v(own, of, id)) }],
        back: c.watch ? "Undone · Not Watching" : "Undone · Nothing Is Tracked",
      });
    }

    case "revoke_decision":
      if (!await own.revoke(c.id)) return failed("That decision is gone or revoked already · Nothing was changed");
      return done(own, { receipt: `Revoked · ${titleCase(c.decision)}`, toast: "Decision Revoked", refs: [ref("decision", c.id, titleCase(c.decision))], steps: [{ act: "unrevoke", id: c.id, name: c.decision }], back: `Back in Force · ${titleCase(c.decision)}` });

    case "log_set": {
      const made = await own.logSet(c.set);
      if (!made) return failed("Couldn't Log That Set · Open Training to Log It");
      const words = setWords(c.set, made.name);
      return done(own, { receipt: `Logged ${words}${made.where === "quick" ? " to Quick Log" : ""}`, toast: `Logged ${words}`, refs: [], steps: [{ act: "set", ...made }], back: `Took Back ${words}` });
    }

    case "amend_set": {
      const l: Logged = { where: c.where, name: c.name, at: c.at };
      if (!await own.amendSet(l, { ...(c.to.w !== c.from.w && c.to.w !== undefined ? { w: c.to.w } : {}), ...(c.to.r !== c.from.r && c.to.r !== undefined ? { r: c.to.r } : {}) })) return failed("That Set Is Gone · Nothing Changed");
      return done(own, { receipt: `Changed to ${setWords(c.to, c.name)}`, toast: `Changed to ${setWords(c.to, c.name)}`, refs: [], steps: [{ act: "set", ...l, back: { ...(c.from.w !== undefined ? { w: c.from.w } : {}), ...(c.from.r !== undefined ? { r: c.from.r } : {}) } }], back: `Back to ${setWords(c.from, c.name)}` });
    }

    case "correct": {
      const now = await own.read(c.of, c.id) as (TaskData & EventData) | null;
      if (!now) return failed(c.of === "task" ? "That task is gone · Nothing was changed" : "That Event Is Gone · Nothing Was Changed");
      const words = c.of === "task" ? "text" : "title", title = c.of === "task" ? now.text : now.title;
      const change: Record<string, unknown> = c.fix.kind === "retitle" ? { [words]: c.fix.title, ...(c.fix.personId !== undefined ? { personId: c.fix.personId } : {}) } : { personId: c.fix.kind === "person" ? c.fix.personId : null };
      const was: Record<string, unknown> = c.fix.kind === "retitle" ? { [words]: title, ...(c.fix.personId !== undefined ? { personId: now.personId ?? null } : {}) } : { personId: now.personId ?? null };
      if (!await own.fields(c.of, c.id, change)) return failed("Couldn't Save · Check Your Connection");
      const name = c.fix.kind === "retitle" ? c.fix.title : title;
      return done(own, {
        receipt: c.fix.kind === "retitle" ? `Fixed: ${name}` : c.fix.kind === "person" ? `Fixed: ${name} · With ${c.fix.name}` : `Fixed: ${name} · Person Taken Off`,
        toast: "Fixed", refs: [ref(c.of, c.id, name)], steps: [{ act: "fields", of: c.of, id: c.id, name, data: was, ...(await v(own, c.of, c.id)) }], back: `Undone · ${title} Is as It Was`,
      });
    }

    case "edit": return c.on ? editOne(c, c.on, own) : edit(c, own);

    case "add_to_note": {
      const id = await own.addLines(c.id ?? "", c.title, c.lines, !!c.make);
      if (!id) return failed(c.make ? OFFLINE : "That Note Is Gone · Nothing Was Changed");
      return done(own, {
        receipt: `${c.make ? "Saved" : "Added to"}${c.make ? ":" : ""} ${c.title}\n${c.lines.join("\n")}`, toast: `Added to ${c.title}`, refs: [ref("note", id, c.title)],
        steps: [c.make ? { act: "drop", of: "note", id, name: c.title, ...(await v(own, "note", id)) } : { act: "cut", id, name: c.title, lines: c.lines }], back: `Undone · ${c.title} Is as It Was`,
      });
    }

    case "remember": {
      if (c.was) {
        // The one it takes the place of is reworded where it is, so there is one record and one answer. Gone since: it is simply kept.
        const now = await own.fact(c.was.of, c.was.id);
        if (now !== null && now !== c.was.text && now !== c.text) return failed("That Changed Since · Nothing Was Changed");
        if (now !== null) {
          if (now !== c.text && !await own.setFact(c.was.of, c.was.id, c.text)) return failed(OFFLINE);
          return done(own, { receipt: `HAiGEN will remember that: ${c.text}\nIt was: ${c.was.text}`, toast: "Remembered", refs: [ref("fact", c.was.id, c.text)],
            steps: [{ act: "fact", of: c.was.of, id: c.was.id, name: c.text, now: c.text, words: c.was.text }], back: `Undone · ${c.was.text}` });
        }
      }
      const made = await own.remember(c);
      if (!made) return failed(OFFLINE);
      return done(own, { receipt: `HAiGEN will remember that: ${c.text}`, toast: "Remembered", refs: [ref("fact", made.id, c.text)], steps: [{ act: "fact", ...made, name: c.text, now: c.text }], back: "Undone · Nothing Is Saved" });
    }

    case "delete_record": {
      const was = await own.remove(c.of, c.id);
      if (!was) return failed(`That ${DELETED_WORD[c.of]} Is Gone · Nothing Was Changed`);
      if (c.of === "strand" || c.of === "memory") return done(own, { receipt: `Forgotten: ${c.title}`, toast: "Forgotten", refs: [], steps: [{ act: "restore", of: c.of, id: c.id, name: c.title, data: was.data }], back: `Undone · ${c.title}` });
      return done(own, { receipt: `Deleted: ${c.title}`, toast: `Deleted: ${c.title}`, refs: [], steps: [{ act: "restore", of: c.of, id: c.id, name: c.title, data: was.data, ...(was.links.length ? { links: was.links } : {}) }], back: `Undone · ${c.title} Is Back` });
    }

    case "restore": {
      const kind = c.of === "reminder" ? "task" : c.of;
      // Back already (his other phone, or a second tap): that is what was asked for.
      const here = kind === "person" || kind === "decision" ? null : await own.read(kind, c.id).catch(() => null) as { deletedAt?: unknown } | null;
      const back = here && !here.deletedAt ? true : await own.unTrash(c.of, c.id).catch(() => undefined);
      if (back === undefined) return failed(NOT_REACHED);
      if (!back) return failed(`That ${RESTORED_WORD[c.of]} Is Not in the Trash Now · Nothing Was Changed`);
      const links = typeof back === "object" ? linksBackWords(back) : "";
      return done(own, { receipt: `Put Back: ${c.title}${links ? `\n${links}` : ""}`, toast: `Put Back: ${c.title}`, refs: [rings(ref(kind, c.id, c.title), c.of === "reminder")],
        steps: [{ act: "trash", of: c.of, id: c.id, name: c.title }], back: `Undone · ${c.title} Is Deleted Again` });
    }

    case "draft_message": {
      if (c.about) {
        // The message is about the event as it stands NOW: one moved again since is not written about from memory.
        const now = await own.read("event", c.about.id) as EventData | null;
        if (c.about.now ? !now || !sameEvent(eventFacts(now), c.about.now) : !!now) return failed("The event changed since · Check it first");
      }
      // A text is opened in Messages by his own tap on the card or on this line; nothing is kept for it here.
      if (c.medium === "text") return done(own, { receipt: `Text for ${c.name} · Not sent\n\n${c.body}`, toast: "Text Ready", refs: c.personId ? [ref("person", c.personId, c.name)] : [], steps: [], back: "" });
      if (!c.email && !c.medium) return failed(`${c.name} has no email on file · Add one and try again`);
      if (!own.draft({ to: c.email, subject: c.subject, body: c.body })) return failed("The draft could not be saved on this phone");
      return done(own, { receipt: `${c.note ?? `Draft for ${c.name} · Not sent`}\n\n${c.body}`, toast: "Draft Ready", refs: c.personId ? [ref("person", c.personId, c.name)] : [], steps: [], back: "" });
    }
  }
}

/** The record as this change left it, so the Undo can tell a newer edit from its own. */
async function v(own: OwnWrites, of: StepKind, id: string): Promise<{ v?: string }> {
  const print = await fingerprint(await own.read(of, id).catch(() => null));
  return print ? { v: print } : {};
}

const GONE: Record<EditOf, string> = { task: "That task is gone · Nothing was changed", event: "That Event Is Gone · Nothing Was Changed", note: "That Note Is Gone · Nothing Was Changed",
  waiting: "That Follow-Up Is Gone · Nothing Was Changed", project: "That Project Is Gone · Nothing Was Changed", goal: "That Goal Is Gone · Nothing Was Changed", expense: "That Expense Is Gone · Nothing Was Changed", bill: "That Bill Is Gone · Nothing Was Changed" };

/** A record made, a bill paid, a number set. */
async function other(c: OtherChange, own: OwnWrites): Promise<Executed> {
  const r = await own.other(c);
  if ("no" in r) return failed(r.no || OFFLINE);
  const says = otherSays(c), name = otherSubject(c), kind = c.kind === "create_record" ? (c.of === "area" ? "category" : c.of) : c.kind === "pay_bill" ? "bill" : c.kind === "set_balance" && c.where !== "tracker" ? "account" : null;
  // Filed in the area it was made for. When that did not go through the area stands, and the line says which half is missing.
  if (c.kind === "create_record" && c.file) {
    const put = await edit({ kind: "edit", of: c.file.of, items: [{ id: c.file.id, title: c.file.title }], set: { act: "area", area: r.id, name: c.title } }, own);
    if (put.ok && put.kept?.kind === "steps") return done(own, { ...says, refs: [ref("category", r.id, name), ref(c.file.of, c.file.id, c.file.title)], steps: [...put.kept.steps, { act: "drop", of: c.of, id: r.id, name, ...(await v(own, c.of, r.id)) }] });
    const { file, ...bare } = c;
    return done(own, { ...otherSays(bare), receipt: `${otherSays(bare).receipt}\n${file.title} Is Where It Was`, refs: [ref("category", r.id, name)], steps: [{ act: "drop", of: c.of, id: r.id, name, ...(await v(own, c.of, r.id)) }] });
  }
  if (c.kind === "create_record" && c.tasks) {
    const put: { id: string; title: string }[] = [];
    for (const [i, title] of c.tasks.entries()) { const id = await own.taskIn(title, r.id, c.area, c.taskIds?.[i]).catch(() => null); if (id) put.push({ id, title }); }
    const lost = c.tasks.length - put.length;
    return done(own, { ...says, receipt: [says.receipt.split("\n")[0]!, ...put.map((t) => t.title), says.receipt.split("\n").slice(1).join("\n"), lost ? `${count(lost, "Task")} Not Saved` : ""].filter(Boolean).join("\n"),
      refs: [ref(c.of, r.id, name), ...put.map((t) => ref("task", t.id, t.title))],
      // Its tasks first. With the project gone they are nobody's, and would look as if he had changed them.
      steps: [...await Promise.all(put.map(async (t): Promise<UndoStep> => ({ act: "drop", of: "task", id: t.id, name: t.title, ...(await v(own, "task", t.id)) }))), { act: "drop", of: c.of, id: r.id, name, ...(await v(own, c.of, r.id)) }] });
  }
  // On top of what the day had: the line says what it comes to.
  const had = c.kind === "log_metric" && c.add && typeof r.was?.value === "number" ? r.was.value : 0;
  if (had && c.kind === "log_metric") says.receipt = `${says.receipt} · ${(Math.round((had + c.value) * 100) / 100).toLocaleString("en-US")}${c.unit ? ` ${titleCase(c.unit)}` : ""} in All`;
  const step: UndoStep = c.kind === "create_record" ? { act: "drop", of: c.of, id: r.id, name, ...(await v(own, c.of, r.id)) } : { act: "other", change: c, id: r.id, name, was: r.was ?? null };
  return done(own, { ...says, refs: kind ? [ref(kind, r.id, name)] : [], steps: [step] });
}
/** One change to one record or to several. Each is read again just before it is touched; what could not be changed is said, and is `rest`. */
async function edit(c: Extract<AppChange, { kind: "edit" }>, own: OwnWrites): Promise<Executed> {
  if (c.of === "event" && c.set.act === "repeat" && c.set.again) return comeBack(c.items[0]!, c.set, own);
  const made: { id: string; name: string; was: Record<string, unknown>; rings: boolean }[] = [], missed: typeof c.items = [], already: string[] = [];
  let why = "", next: string | undefined;
  for (const item of c.items) {
    const now = await seen(own, c.of, item.id) as (TaskData & EventData) | null | undefined;
    if (now === undefined) { why = NOT_REACHED; continue; }
    if (!now) { why = GONE[c.of]; continue; }
    const name = c.of === "task" ? now.text : c.of === "expense" ? (now as unknown as { merchant: string }).merchant : c.of === "bill" ? (now as unknown as { vendor: string }).vendor : now.title || "Untitled";
    if (name !== item.title) { why = `That ${EDIT_NOUN[c.of]} Changed Since · Nothing Was Changed`; continue; }
    if (c.set.act === "reword" && !linesIn(now as unknown as NoteData).includes(c.set.line)) { why = "That Line Changed Since · Nothing Was Changed"; continue; }
    const was = Object.fromEntries(fieldsOf(c.of, c.set, !!now.reminder).map((k) => [k, (now as unknown as Record<string, unknown>)[k] ?? null]));
    const r = await own.edit(c.of, item.id, c.set).catch(() => null);
    if (!r?.ok) { why = OFFLINE; missed.push(item); continue; }
    if (!r.changed) { already.push(name); continue; }
    next = r.next;
    made.push({ id: item.id, name, was, rings: c.of === "task" && !!now.reminder });
  }
  if (!made.length) return failed(already.length ? `${already.length > 1 ? "Those Are" : lineCase(already[0]!) + " Is"} Already That Way · Nothing Changed` : why || GONE[c.of]);
  const names = made.map((m) => m.name), lost = c.items.length - made.length - already.length;
  const words = editReceipt(c.set, names, next, c.of, made.every((m) => m.rings)), set = c.set;
  return done(own, {
    receipt: words + (lost ? `\n${lost} Not Changed · ${why}` : ""), toast: words.split("\n")[0]!, refs: made.map((m) => rings(ref(c.of, m.id, c.set.act === "rename" ? c.set.to : m.name), c.set.act !== "unring" && (m.rings || (c.of === "task" && c.set.act === "remind")))),
    steps: await Promise.all(made.map(async (m): Promise<UndoStep> => (set.act === "tick" && c.of === "note" ? { act: "tick", id: m.id, name: m.name, line: set.line, done: !set.done } : set.act === "reword" ? { act: "reword", id: m.id, name: m.name, line: set.to, to: set.line, ...(set.after ? { after: set.after } : {}) } : { act: "fields", of: c.of, id: m.id, name: m.name, data: m.was, ...(await v(own, c.of, m.id)) }))),
    back: names.length === 1 ? `Undone · ${names[0]} Is as It Was` : `Undone · ${names.length} Put Back`,
    ...(missed.length ? { rest: { ...c, items: missed } } : {}),
  });
}

/** How often an event comes back, from its next day on. What has been keeps the way it had, so a season of practices is not rewritten. */
async function comeBack(item: { id: string; title: string }, set: Extract<RecordSet, { act: "repeat" }>, own: OwnWrites): Promise<Executed> {
  const now = await seen(own, "event", item.id) as EventData | null | undefined;
  if (now === undefined) return failed(NOT_REACHED);
  if (!now) return failed(GONE.event);
  if (now.title !== item.title) return failed("That Event Changed Since · Nothing Was Changed");
  const series = await own.repeatFrom(item.id, set).catch(() => null);
  if (!series) return failed(OFFLINE);
  const words = editReceipt(set, [now.title], undefined, "event"), was = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, (now as unknown as Record<string, unknown>)[k] ?? null]));
  return done(own, {
    receipt: words, toast: words.split("\n")[0]!, refs: [ref("event", series, now.title)],
    steps: series === item.id ? [{ act: "fields", of: "event", id: item.id, name: now.title, data: was(fieldsOf("event", set, false)), ...(await v(own, "event", item.id)) }]
      : [{ act: "drop", of: "event", id: series, name: now.title, ...(await v(own, "event", series)) }, { act: "fields", of: "event", id: item.id, name: now.title, data: was(["until"]) }],
    back: `Undone · ${now.title} Is as It Was`,
  });
}
/** One day of a repeat, changed by itself ("Thursday's practice is at Lincoln Park instead"): it leaves the repeat for that day and stands on its own
 *  with the change in it, as "Just This One" does on the calendar. The rest stay as they were. */
async function editOne(c: Extract<AppChange, { kind: "edit" }>, day: string, own: OwnWrites): Promise<Executed> {
  const item = c.items[0]!, now = await seen(own, "event", item.id) as EventData | null | undefined, set = c.set;
  if (now === undefined) return failed(NOT_REACHED);
  if (!now) return failed(GONE.event);
  if (now.title !== item.title) return failed("That Event Changed Since · Nothing Was Changed");
  const title = set.act === "rename" ? set.to : now.title;
  const made = await own.moveOneDay(item.id, day, { title, opts: {
    ...dayCopy(now), date: day, start: now.start, ...(now.end ? { end: now.end } : {}),
    ...(set.act === "place" ? { location: set.to } : set.act === "length" ? { end: set.end } : set.act === "alert" ? { remindMin: set.mins ?? undefined } : set.act === "area" ? { category: set.area }
      : set.act === "note" ? { notes: [now.notes, set.add].filter(Boolean).join("\n") } : {}),
    ...(set.act === "person" ? { personId: set.person ?? undefined } : {}),
  } }, c.copyId);
  if (!made) return failed("Not Saved · Check the Event");
  return done(own, {
    receipt: lineCase(set.act === "rename" ? `Renamed: ${title}` : `${title} · ${saysOf(set)}`) + `\n${weekdayShortDate(day)} · The Rest Stay as They Were`, toast: lineCase(`${title} · ${saysOf(set)}`), refs: [ref("event", made, title)],
    steps: [
      { act: "drop", of: "event", id: made, name: title, ...(await v(own, "event", made)) },
      { act: "fields", of: "event", id: item.id, name: now.title, data: { exdates: now.exdates ?? null } },
    ],
    back: lineCase(`Undone, ${now.title} Is as It Was`),
  });
}
/** Everything one day of a repeat takes with it when it stands on its own: its area, its place, its alert and the rest. */
const dayCopy = (e: EventData) => ({ ...(e.category ? { category: e.category } : {}), ...(e.location ? { location: e.location } : {}), ...(typeof e.remindMin === "number" ? { remindMin: e.remindMin } : {}), ...carriedFields(e) });

async function save(c: Extract<AppChange, { kind: "save" }>, own: OwnWrites): Promise<Executed> {
  const saved: SavedEntity[] = [], kept: PlannedSave[] = [], missed: PlannedSave[] = [], steps: UndoStep[] = [];
  let full = false, note: string | undefined, lost = false, unverified = false;
  const ringing = new Set<string>();
  for (const p of c.plan) {
    let r;
    try { r = await own.save(p); }
    catch { missed.push(p); lost = true; continue; }
    if (r.full) full = true;
    if (r.note) note = r.note;
    if (!r.saved.length) { missed.push(p); continue; }
    for (const entity of r.saved) {
      const row = await own.readSaved(entity).catch(() => null);
      if (row === null) unverified = true;
      const line = writtenLine(p, entity, row);
      const s = { ...entity, title: line.title };
      if (line.result?.reminder) ringing.add(s.id);
      saved.push(s);
      kept.push(line);
      const print = await fingerprint(row);
      steps.push({ act: "unsave", entity: s, ...(print ? { v: print } : {}) });
    }
  }
  if (!saved.length) {
    const why = full ? "The Brain is full · Prune it in What HAiGEN Knows" : lost ? OFFLINE : note ?? "Nothing to save in that";
    return failed(c.plan.length === 1 ? why : [why, ...missed.map((p) => `Not Saved: ${p.title}`)].join("\n"));
  }
  const names = { area: (id: string) => c.names?.[id], person: (id: string) => c.names?.[id] };
  const first = saved[0]!, one = saved.length === 1 || sameThings(kept).length === 1;
  // SEVERAL AT ONCE, AND THE RECEIPT SAYS WHAT THEY ARE (Dave, 28 December 2026: a receipt says what kind of thing it made). "Saved 2 items" named no kind
  // and had no link that did. All of one kind are called that; a mix is still counted as items, with each line under it.
  const kinds = new Set(saved.map((x) => (ringing.has(x.id) ? "reminder" : x.kind))), many = `Saved ${saved.length} ${(kinds.size === 1 ? SEVERAL[[...kinds][0]!] : undefined) ?? "items"}`;
  const lines = [
    one ? (first.kind === "fact" ? `HAiGEN will remember that: ${first.title}` : first.kind === "person" ? first.title : `Saved: ${planLines(kept, names)}`) : `${many}\n\n${planLines(kept, names)}`,
    ...missed.map((p) => `Not Saved: ${p.title}${full && p.kind === "fact" ? " · The Brain is full" : ""}`),
  ];
  return done(own, {
    receipt: lines.join("\n"), toast: one ? "Saved" : many, written: kept, ...(unverified ? { unverified: true } : {}),
    refs: saved.map((s) => rings(ref(s.kind, s.id, s.title), ringing.has(s.id))), steps,
    back: "Undone · Nothing Is Saved",
    ...(missed.length ? { rest: { ...c, plan: missed } } : {}),
  });
}

type Move = Extract<AppChange, { kind: "move_event" }>;
const slotOf = (e: { date: string; start: string; end?: string }): Slot => ({ date: e.date, start: e.start, ...(e.end ? { end: e.end } : {}) });

const sameSlot = (a: Slot, b: Slot): boolean => a.date === b.date && a.start === b.start && (b.end === undefined || a.end === b.end);

async function move(c: Move, now: EventData, own: OwnWrites): Promise<Executed> {
  if (!await own.moveEvent(c.id, slotOf(now), c.to)) return failed("Not Saved · Check the Event");
  return moved(c, now, own);
}

/** How long it is, in minutes. One with no end has none. */
const lasts = (s: Slot): number => (s.end ? (Number(s.end.slice(0, 2)) * 60 + Number(s.end.slice(3)) - Number(s.start.slice(0, 2)) * 60 - Number(s.start.slice(3)) + 1440) % 1440 : 0);
/** What is said of a move once the event stands where he asked for it, and the way back to where the card found it. */
async function moved(c: Move, now: EventData, own: OwnWrites): Promise<Executed> {
  const was = slotOf(c.was), stayed = sameSlot(was, c.to);
  return done(own, {
    receipt: stayed ? lineCase(`${now.title} Is Already ${slotWords(c.to)}`) : lineCase(`Moved ${now.title}, Now ${slotWords(c.to)}${lasts(c.to) !== lasts(was) && c.to.end ? ` to ${at(c.to.end)}` : ""}`) + "\n" + (c.instead ? "Nothing Overlaps" : `Was ${slotWords(was)}`),
    toast: lineCase(`Moved ${now.title}`), refs: [ref("event", c.id, now.title)],
    steps: stayed ? [] : [{ act: "fields", of: "event", id: c.id, name: now.title, data: { date: was.date, start: was.start, end: was.end ?? null }, ...(await v(own, "event", c.id)) }],
    back: lineCase(`Undone, ${now.title} Is Back to ${slotWords(was)}`),
  });
}

async function moveOne(c: Move, now: EventData, own: OwnWrites): Promise<Executed> {
  const day = c.on ?? now.date;
  const made = await own.moveOneDay(c.id, day, { title: now.title, opts: { date: c.to.date, start: c.to.start, ...(c.to.end ? { end: c.to.end } : {}), ...dayCopy(now) } }, c.copyId);
  if (!made) return failed("Not Saved · Check the Event");
  return done(own, {
    receipt: lineCase(`Moved ${now.title}, Now ${slotWords(c.to)}`) + "\nJust This One · The Rest Stay as They Were", toast: lineCase(`Moved ${now.title}`), refs: [ref("event", made, now.title)],
    steps: [
      { act: "drop", of: "event", id: made, name: now.title, ...(await v(own, "event", made)) },
      { act: "fields", of: "event", id: c.id, name: now.title, data: { exdates: now.exdates ?? null } },
    ],
    back: lineCase(`Undone, ${now.title} Is Back to ${slotWords({ date: day, start: now.start })}`),
  });
}

async function moveAll(c: Move, now: EventData, own: OwnWrites): Promise<Executed> {
  const day = c.on ?? now.date;
  // From this day on: the days already gone keep the time they had.
  const series = await own.moveFrom(c.id, day, c.to);
  if (!series) return failed("Not Saved · Check the Event");
  return done(own, {
    // "Piano ends at 6:30", every one of them: it starts when it always did.
    receipt: c.to.start === now.start && c.to.end ? lineCase(`Every ${now.title} Ends at ${at(c.to.end)}`) + `\nFrom ${dayOf({ date: day, start: c.to.start })}${now.end ? ` · Was ${at(now.end)}` : ""}`
      : lineCase(`Moved Every ${now.title} to ${at(c.to.start)}`) + `\nFrom ${dayOf({ date: day, start: c.to.start })} · Was ${at(now.start)}`,
    toast: lineCase(`Moved Every ${now.title}`), refs: [ref("event", series, now.title)],
    steps: series === c.id
      ? [{ act: "fields", of: "event", id: c.id, name: now.title, data: { start: now.start, end: now.end ?? null }, ...(await v(own, "event", c.id)) }]
      : [{ act: "drop", of: "event", id: series, name: now.title, ...(await v(own, "event", series)) }, { act: "fields", of: "event", id: c.id, name: now.title, data: { until: now.until ?? null } }],
    back: lineCase(`Undone, Every ${now.title} Is Back`),
  });
}
