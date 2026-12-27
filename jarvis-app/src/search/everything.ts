import { useCallback, useRef } from "react";
import { useCategories, useOptionalDecisions, useOptionalFiles, useOptionalGoals, useOptionalLedger, useOptionalMoney, useOptionalNotes, useOptionalPeople, useOptionalProjects, useOptionalStrands, useOptionalBrainMemory, useSchedule, useStore, useTasks, useUserId } from "../data/NotesProvider";
import { WaitingService } from "../substrate/waiting/WaitingService";
import { withoutPrivate } from "../categories/privateAreas";
import { docsOf, find, type Sources } from "./find";

export interface Found { kind: string; id: string; label: string }
/** Every list one search reads, and the names of the ones that could not be read. A list that failed is never an empty list. */
export interface Everything { src: Sources; unread: string[] }

/** ONE READ FOR ONE SEARCH (10/10 item 17): the conversation's "search X" and the sidebar's as-you-type list read the same lists through
 *  here and are ranked by the same finder, so they cannot disagree. As he types, a read is held for 20 seconds so a word typed letter by
 *  letter reads once; the conversation asks for a fresh one. */
export function useEverything(): (fresh?: boolean) => Promise<Everything> {
  const tasks = useTasks(), schedule = useSchedule(), cats = useCategories(), notes = useOptionalNotes(), people = useOptionalPeople(), projects = useOptionalProjects();
  const goals = useOptionalGoals(), decisions = useOptionalDecisions(), strands = useOptionalStrands(), told = useOptionalBrainMemory(), files = useOptionalFiles(), money = useOptionalMoney(), ledger = useOptionalLedger();
  const store = useStore(), uid = useUserId();
  const held = useRef<{ at: number; all: Promise<Everything> } | null>(null);
  // `fresh`: a question asked in the conversation reads now, so what he saved a moment ago is found. Typing reuses the held read.
  return useCallback((fresh?: boolean) => {
    let h = held.current;
    if (fresh || !h || Date.now() - h.at > 20_000) h = held.current = { at: Date.now(), all: (async () => {
      const unread: string[] = [];
      const read = <T,>(what: string, p: Promise<T[]> | undefined): Promise<T[]> => (p ? p.catch(() => { unread.push(what); return [] as T[]; }) : Promise.resolve([]));
      const [t, e, n, p, pr, a, g, c, d, f, st, facts, bills, receipts, waiting] = await Promise.all([read("Tasks", tasks.listTasks()), read("Your Schedule", schedule.listEvents()), read("Notes", notes?.listNotes()),
        read("Contacts", people?.list()), read("Projects", projects?.list()), read("Accounts", money?.list()), read("Goals", goals?.list()), read("Areas", cats.list()), read("Decisions", decisions?.list()),
        read("Files", files?.list("money")), read("What HAiGEN Knows", strands?.list()), read("What HAiGEN Knows", told?.list()), read("Bills", ledger?.listBills()), read("Receipts", ledger?.listReceipts()),
        read("Waiting", store && uid ? new WaitingService(store, uid).list() : undefined)]);
      // Private areas stay out of search, as they always have.
      const open = withoutPrivate({ tasks: t, events: e, notes: n, people: p, projects: pr, accounts: a, goals: g, categories: c, decisions: d, files: f, strands: st });
      return { src: { ...open, facts, bills, receipts, waiting }, unread: [...new Set(unread)] };
    })() };
    return h.all;
  }, [tasks, schedule, cats, notes, people, projects, goals, decisions, strands, told, files, money, ledger, store, uid]);
}

/** Everything of his the words find, best first, as he types: read once when he starts, then matched here with no wait and no AI. */
export function useFindEverything(): (words: string) => Promise<Found[]> {
  const everything = useEverything();
  return useCallback(async (words: string) => {
    if (words.trim().length < 2) return [];
    const { src } = await everything();
    return find(words, docsOf(src), src.people).hits.map((h) => ({ kind: h.kind, id: h.id, label: h.label }));
  }, [everything]);
}
