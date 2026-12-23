import { useCallback, useRef } from "react";
import { useCategories, useOptionalDecisions, useOptionalFiles, useOptionalGoals, useOptionalLedger, useOptionalMoney, useOptionalNotes, useOptionalPeople, useOptionalProjects, useOptionalStrands, useSchedule, useTasks } from "../data/NotesProvider";
import { findAnswer } from "../chat/oneDoor";
import { runSearch, type SearchInput } from "./search";
import { flagOn } from "../substrate/flags";

export interface Found { kind: string; id: string; label: string }

/** Everything of his the words find, best first, as he types: read once when he starts, then matched here with no wait and no AI. */
export function useFindEverything(): (words: string) => Promise<Found[]> {
  const tasks = useTasks(), schedule = useSchedule(), cats = useCategories(), notes = useOptionalNotes(), people = useOptionalPeople(), projects = useOptionalProjects();
  const goals = useOptionalGoals(), decisions = useOptionalDecisions(), strands = useOptionalStrands(), files = useOptionalFiles(), money = useOptionalMoney(), ledger = useOptionalLedger();
  const held = useRef<{ at: number; all: Promise<{ data: SearchInput; bills: { id: string; data: { vendor: string } }[] }> } | null>(null);
  return useCallback(async (words: string) => {
    if (words.trim().length < 2) return [];
    const read = <T,>(p: Promise<T[]> | undefined): Promise<T[]> => p ? p.catch(() => [] as T[]) : Promise.resolve([]);
    let h = held.current;
    if (!h || Date.now() - h.at > 20_000) h = held.current = { at: Date.now(), all: (async () => {
      const [t, e, n, p, pr, a, g, c, d, f, st, bills] = await Promise.all([read(tasks.listTasks()), read(schedule.listEvents()), read(notes?.listNotes()), read(people?.list()), read(projects?.list()),
        read(money?.list()), read(goals?.list()), read(cats.list()), read(decisions?.list()), read(files?.list("money")), read(strands?.list()), read(ledger?.listBills())]);
      return { data: { tasks: t, events: e, notes: n, people: p, projects: pr, accounts: a, goals: g, categories: c, decisions: d, files: f, strands: st }, bills };
    })() };
    const { data, bills } = await h.all;
    const refs = findAnswer(runSearch(words, data, { links: flagOn("memory_v1") }), words).refs.map((r) => ({ kind: r.kind, id: r.id, label: r.label }));
    const asked = words.trim().toLowerCase().split(/\s+/);
    return [...refs, ...bills.filter((b) => asked.every((w) => b.data.vendor.toLowerCase().includes(w))).map((b) => ({ kind: "bill", id: b.id, label: b.data.vendor }))];
  }, [tasks, schedule, cats, notes, people, projects, goals, decisions, strands, files, money, ledger]);
}
