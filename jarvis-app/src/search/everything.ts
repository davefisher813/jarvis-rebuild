import { useCallback, useRef } from "react";
import { useCategories, useOptionalDecisions, useOptionalFiles, useOptionalGoals, useOptionalLedger, useOptionalMoney, useOptionalNotes, useOptionalPeople, useOptionalProjects, useOptionalStrands, useOptionalBrainMemory, useOptionalTrash, useSchedule, useStore, useTasks, useUserId } from "../data/NotesProvider";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { deletedNotes } from "../data/trashLabels";
import { inPrivateArea, withoutPrivate } from "../categories/privateAreas";
import { todayISO } from "../tasks/grouping";
import { useOptionalSession } from "../auth/AuthProvider";
import { supabase } from "../auth/supabaseClient";
import { flagOn } from "../substrate/flags";
import { searchMail, type MailFound } from "../chat/searchMail";
import { coverageOf } from "./coverage";
import { docsOf, find, mailQuery, readAsk, searchAsk, type Doc, type Sources, type TrashLike } from "./find";
import { openedLately } from "./opened";
import { ENTITY_NOTE, ENTITY_TASK } from "../notes/types";
import { ENTITY_EVENT } from "../schedule/types";
import { ENTITY_PROJECT } from "../projects/types";
import { ENTITY_GOAL } from "../life/types";
import { ENTITY_PERSON } from "../people/types";
import { ENTITY_DECISION } from "../decisions/types";
import { ENTITY_MONEY_BILL, ENTITY_MONEY_RECEIPT } from "../money/ledger/types";
import { ENTITY_WAITING } from "../substrate/waiting/types";
import { ENTITY_FILE } from "../files/types";
import { ENTITY_CATEGORY } from "../categories/types";
import { ENTITY_ACCOUNT } from "../money/types";
import { ENTITY_STRAND } from "../brain/strands/types";
import { BRAIN_MEMORY_ENTITY } from "../ai/brainMemory";
import { TRASH_TYPES } from "../data/trash";

// WHEN EACH RECORD WAS ADDED AND LAST CHANGED. The lists the services hand over are a record's id and its words; the day it was made and
// the day of its last write are on the stored row (jarvis-core `Item`), which the search needs for "last week" and for Just Added. The
// rows are asked of the same store in the same breath as the lists, and the store answers both from one read (its three-second copy), so
// this costs no second trip. A stamp that could not be read leaves a record with no day of its own; its list is still the list.
const STAMPED = [ENTITY_TASK, ENTITY_EVENT, ENTITY_PERSON, ENTITY_PROJECT, ENTITY_GOAL, ENTITY_DECISION, ENTITY_MONEY_BILL, ENTITY_MONEY_RECEIPT, ENTITY_WAITING, ENTITY_FILE];
export const SEARCH_LISTS = [...new Set([...STAMPED, ...TRASH_TYPES, ENTITY_NOTE, ENTITY_CATEGORY, ENTITY_ACCOUNT, ENTITY_STRAND, BRAIN_MEMORY_ENTITY])];
type Stamp = { createdAt?: number; serverTime?: number };
const stamped = <T extends { id: string }>(rows: T[], when: ReadonlyMap<string, Stamp>): T[] => (when.size ? rows.map((r) => { const w = when.get(r.id); return w ? { ...r, ...w } : r; }) : rows);

/** One thing found, as the menu draws it: its name, the exact line that matched, and its day. */
export interface Found { kind: string; id: string; label: string;
  line?: string;
  /** Its day: the one that answers a time or a state asked for, or else its own. */
  day?: string;
  state?: "done" | "deleted";
  reminder?: true }
/** What one search in the menu found. */
export interface Looked {
  hits: Found[];
  /** What was read as a time or a state ("Done Last Week"), and how many of the hits, from the first, it found (search/find.ts). */
  read?: { label: string; n: number };
  /** A name two contacts fit: they are the hits, and nothing of either is joined until one is opened. */
  ask?: string;
  /** What the search could not cover (search/coverage.ts). `notes` are said beside any answer; `onMiss` only when nothing was found. */
  notes: string[]; onMiss: string[];
}
/** Every list one search reads, and the names of the ones that could not be read. A list that failed is never an empty list. */
export interface Everything { src: Sources; unread: string[];
  /** The ids private areas took out of the lists, so what hung off them stays out wherever else it is kept (the Trash). */
  hidden?: ReadonlySet<string> }

/** ONE READ FOR ONE SEARCH (10/10 item 17): the conversation's "search X" and the sidebar's as-you-type list read the same lists through
 *  here and are ranked by the same finder, so they cannot disagree. As he types, a read is held for 20 seconds so a word typed letter by
 *  letter reads once; the conversation asks for a fresh one. */
export function useEverything(): (fresh?: boolean, withDeleted?: boolean) => Promise<Everything> {
  const tasks = useTasks(), schedule = useSchedule(), cats = useCategories(), notes = useOptionalNotes(), people = useOptionalPeople(), projects = useOptionalProjects();
  const goals = useOptionalGoals(), decisions = useOptionalDecisions(), strands = useOptionalStrands(), told = useOptionalBrainMemory(), files = useOptionalFiles(), money = useOptionalMoney(), ledger = useOptionalLedger();
  const store = useStore(), uid = useUserId(), trash = useOptionalTrash();
  const held = useRef<{ owner: string | null; at: number; withDeleted: boolean; all: Promise<Everything> } | null>(null);
  // `fresh`: a question asked in the conversation reads now, so what he saved a moment ago is found. Typing reuses the held read.
  return useCallback((fresh = false, withDeleted = false) => {
    let h = held.current;
    if (fresh || !h || h.withDeleted !== withDeleted || h.owner !== uid || Date.now() - h.at > 20_000) h = held.current = { owner: uid, withDeleted, at: Date.now(), all: (async () => {
      const unread: string[] = withDeleted && !trash ? ["the Trash"] : [];
      const read = <T,>(what: string, p: Promise<T[]> | undefined): Promise<T[]> => (p ? p.catch(() => { unread.push(what); return [] as T[]; }) : Promise.resolve([]));
      const stamps: Promise<Map<string, Stamp>> = store && uid
        ? Promise.all(STAMPED.map((type) => store.listForUser(uid, type).catch(() => []))).then((lists) => new Map(lists.flat().map((i): [string, Stamp] => [i.id, { ...(i.createdAt !== undefined ? { createdAt: i.createdAt } : {}), serverTime: i.serverTime }])))
        : Promise.resolve(new Map<string, Stamp>());
      const [t0, e0, notesRead, p0, pr0, a, g0, c, d0, f0, st, facts, bills0, receipts0, waiting0, when, copies] = await Promise.all([read("Tasks", tasks.listTasks()), read("Your Schedule", schedule.listEvents()), read("Notes", notes?.listNotes({ includeDeleted: withDeleted })),
        read("Contacts", people?.list()), read("Projects", projects?.list()), read("Accounts", money?.list()), read("Goals", goals?.list()), read("Areas", cats.list()), read("Decisions", decisions?.list()),
        read("Files", files?.list("money")), read("What HAiGEN Knows", strands?.list()), read("What HAiGEN Knows", told?.list()), read("Bills", ledger?.listBills()), read("Receipts", ledger?.listReceipts()),
        read("Waiting", store && uid ? new WaitingService(store, uid).list() : undefined), stamps,
        withDeleted ? read("the Trash", trash?.list()) : []]);
      const n = withDeleted ? notesRead.filter((row) => !row.data.deletedAt) : notesRead;
      const t = stamped(t0, when), e = stamped(e0, when), p = stamped(p0, when), pr = stamped(pr0, when), g = stamped(g0, when), d = stamped(d0, when), f = stamped(f0, when);
      const bills = stamped(bills0, when), receipts = stamped(receipts0, when), waiting = stamped(waiting0, when);
      // Private areas stay out of search, as they always have.
      const all = { tasks: t, events: e, notes: n, people: p, projects: pr, accounts: a, goals: g, categories: c, decisions: d, files: f, strands: st };
      const open = withoutPrivate(all);
      const kept = new Set([open.tasks, open.events, open.notes, open.people, open.projects, open.goals, open.categories, open.decisions].flatMap((l) => l.map((x) => x.id)));
      const hidden = new Set([all.tasks, all.events, all.notes, all.people, all.projects, all.goals, all.categories, all.decisions].flatMap((l) => l.map((x) => x.id)).filter((id) => !kept.has(id)));
      const deleted = withDeleted ? openTrash([...copies, ...deletedNotes(notesRead)], hidden) : undefined;
      return { src: { ...open, facts, bills, receipts, waiting, ...(deleted ? { trash: deleted } : {}) }, unread: [...new Set(unread)], hidden };
    })() };
    return h.all;
  }, [tasks, schedule, cats, notes, people, projects, goals, decisions, strands, told, files, money, ledger, store, uid, trash]);
}

/** A copy in the Trash stays out when the record was in a private area, or hung off something that is. */
export function openTrash(rows: readonly TrashLike[], hidden: ReadonlySet<string>): TrashLike[] {
  // A deleted private area is no longer in the live list. Suppress it, its contents and indirect
  // links regardless of the order in which the records were deleted.
  const blocked = new Set(hidden);
  const links = new Map<string, string[]>();
  for (const { id, entityType, data } of rows) {
    if ((entityType === "category" && data.private === true) || inPrivateArea(data)) blocked.add(id);
    const targets = [data.category, data.projectId, data.eventId, data.goalId, data.personId, data.linkedId,
      ...[data.categoryIds, data.tags].flatMap((v) => Array.isArray(v) ? v : []),
      ...(Array.isArray(data.links) ? data.links.map((l) => l?.id) : [])];
    for (const ref of targets) if (typeof ref === "string" && ref) {
      const list = links.get(ref) ?? [];
      list.push(id);
      links.set(ref, list);
    }
  }
  // Set iteration visits newly added ids once, including through cycles.
  for (const id of blocked) for (const linked of links.get(id) ?? []) blocked.add(linked);
  return rows.filter((r) => !blocked.has(r.id));
}

const asFound = (h: { kind: string; id: string; label: string; line?: string; date?: string; on?: string; state?: "done" | "deleted"; reminder?: true }): Found =>
  ({ kind: h.kind, id: h.id, label: h.label, ...(h.line ? { line: h.line } : {}), ...(h.on ?? h.date ? { day: (h.on ?? h.date)! } : {}), ...(h.state ? { state: h.state } : {}), ...(h.reminder ? { reminder: true as const } : {}) });

/** Everything of his the words find, best first, as he types: read once when he starts, then matched here with no wait and no AI. A time
 *  or a state in the words is read as one ("invoice last week", "done", "deleted"); the Trash is read only when he asks for what was
 *  deleted, and held like the rest. What could not be read is said, never drawn as nothing. */
export function useFindEverything(): (words: string, fresh?: boolean, onLocal?: (result: Looked) => void) => Promise<Looked> {
  const everything = useEverything(), uid = useUserId();
  const session = useOptionalSession();
  const client = uid && session?.user?.id === uid ? supabase : null;
  return useCallback(async (words: string, fresh?: boolean, onLocal?: (result: Looked) => void) => {
    if (words.trim().length < 2) return { hits: [], notes: [], onMiss: [] };
    const today = todayISO();
    const { src, unread } = await everything(fresh, readAsk(words, today).state === "deleted");
    const ask = searchAsk(words, today, src.people), mailWords = mailQuery(ask);
    const result = (mail?: MailFound): Looked => {
      const docs = docsOf({ ...src, ...(mail ? { mail: mail.rows, mailNear: !!mail.near, mailByMessage: flagOn("email_intake_v1") } : {}) });
      const found = find(words, docs, src.people, { today });
      const cover = coverageOf(unread, mail?.accounts ?? null, mail?.searched ?? false, today, mail?.partial, mail?.inboxOnly);
      if (found.ask) return { hits: found.ask.people.map((p) => ({ kind: "person", id: p.id, label: p.name })), ask: found.ask.said, notes: cover.always, onMiss: cover.onMiss };
      return { hits: found.hits.map(asFound), ...(found.read ? { read: found.read } : {}), notes: cover.always, onMiss: cover.onMiss };
    };
    // Show local hits while the signed-in cache answers. A menu keystroke never queries Gmail.
    const local = result();
    if (!client || local.ask || mailWords === null) return local;
    if (local.hits.length) onLocal?.({ ...local, onMiss: [] });
    const mail = await searchMail(client, mailWords, undefined, ask.spans).catch(() => null);
    return mail ? result(mail) : local;
  }, [everything, client]);
}

/** WHAT IS RECENT, BEFORE A LETTER IS TYPED (Dave, 28 December 2026: "Everything should be EASY for users."; E4). The last five things added and
 *  the last five opened, each as a hit's own line. They live in the search and nowhere else: a Recents line in the menu was dropped on
 *  purpose. Both are read from the same lists a search reads, so a private area's things are in neither, and a thing he has since
 *  deleted is not offered. */
const ADDED_KINDS = new Set(["task", "event", "note", "person", "project", "goal", "decision", "waiting", "bill", "receipt", "file"]);
export const RECENT_SHOWN = 5;
export function recentOf(docs: readonly Doc[], opened: readonly { kind: string; id: string }[]): { added: Found[]; opened: Found[] } {
  const live = docs.filter((d) => d.state !== "deleted");
  const added = live.filter((d) => ADDED_KINDS.has(d.kind) && d.made !== undefined).sort((a, b) => b.made! - a.made!).slice(0, RECENT_SHOWN);
  const by = new Map(live.map((d) => [d.kind + ":" + d.id, d]));
  const seen = opened.flatMap((o) => { const d = by.get(o.kind + ":" + o.id); return d ? [d] : []; }).slice(0, RECENT_SHOWN);
  return { added: added.map(asFound), opened: seen.map(asFound) };
}
export function useRecentThings(): () => Promise<{ added: Found[]; opened: Found[] }> {
  const everything = useEverything(), owner = useUserId() ?? "";
  return useCallback(async () => recentOf(docsOf((await everything(true)).src), openedLately(owner)), [everything, owner]);
}
