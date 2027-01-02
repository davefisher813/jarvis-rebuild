import { useCallback, useRef } from "react";
import { useCategories, useChat, useOptionalGym, useOptionalLedger, useOptionalMetrics, useOptionalMoney, useOptionalProfile, useOptionalRoutine, useTasks } from "../data/NotesProvider";
import { useEverything } from "../search/everything";
import { useLearnedList } from "./useLearnedList";
import { useOptionalGoogle } from "../connections/google/GoogleSession";
import type { RpcClient } from "../hub/hubClient";
import { askedOf } from "./flagged";
import type { Member } from "./team";
import { needsNow } from "../deliver/queue";
import { inboxPage, readMessage } from "../email/emailClient";
import { cleanBody } from "../messages/bodyText";
import { askSaid } from "../messages/saidWhat";
import { fullThreadsFor, SENT_BODY_CAP } from "../messages/sentBodies";
import { lastContactFor } from "../people/lastContact";
import { activeBills, paydayNext } from "../money/bills";
import { ledgerBillsOut } from "../money/billView";
import { leftToSpend, setAsideTotal } from "../money/budget";
import { protectedRangesOn } from "../routine/types";
import { healthIsPrivate } from "../categories/privateAreas";
import { minToHHMM, todayISO } from "../schedule/calendar";
import { readSamples } from "../shared/timeSense";
import type { AIService } from "../ai/AIService";
import { getWeather, readCoords, readSnapshot } from "../weather/weather";
import { searchMail, type MailDates } from "./searchMail";
import type { Elsewhere } from "./records/world";

/** WHAT DOES NOT COME OFF HIS LISTS (records/world.ts): his mail, his typed balances, sleep and workouts, his agents' work, the other
 *  conversations. Each is read only when a question needs it, says null when it could not be, and is read once for one line. */
export function useElsewhere(client: RpcClient | null, ai: Pick<AIService, "available" | "complete">, /** Who his assistants are (useTeam.ts). */ agents?: () => Promise<readonly Member[]>): (o: Pick<Elsewhere, "history" | "prior" | "about" | "pin">) => Elsewhere {
  const everything = useEverything(), learned = useLearnedList(), allChat = useChat(), tasks = useTasks(), cats = useCategories();
  const money = useOptionalMoney(), ledger = useOptionalLedger(), profile = useOptionalProfile(), routine = useOptionalRoutine(), gym = useOptionalGym(), metrics = useOptionalMetrics(), google = useOptionalGoogle();
  const now = useRef({ ai, google, agents });
  now.current = { ai, google, agents };
  return useCallback((o) => {
    const once = <T,>(read: () => Promise<T>): (() => Promise<T>) => { let held: Promise<T> | null = null; return () => (held ??= read()); };
    const live = once(() => everything(true)), withTrash = once(() => everything(true, true));
    const mail = (words: string, spans?: MailDates) => searchMail(client, words, undefined, spans), hidden = once(async () => healthIsPrivate(await cats.list().catch(() => [])));
    const inbox = once(async () => { if (!client) return null; const r = await inboxPage(client, { limit: 60 }).catch(() => null); return r?.ok ? r.value.rows : null; });
    const apis = () => (now.current.google?.apis("mail") ?? []).map((a) => a.api), theirs = client ? askedOf(client) : null;
    return {
      needs: () => needsNow(), agents: once(async () => (await now.current.agents?.().catch(() => [])) ?? []), ...(theirs ? { flags: theirs.flags, looked: theirs.looked, room: theirs.said, asked: theirs.asked } : {}),
      ...o, mail, inbox, learned, ticked: () => readSamples(), allSaid: once(() => allChat.list().catch(() => [])),
      everything: (withDeleted) => withDeleted ? withTrash() : live(),
      lastMail: async (email) => {
        const found = await mail(email), row = found.rows.filter((r) => r.from_address.toLowerCase() === email.toLowerCase()).sort((a, b) => b.internal_date.localeCompare(a.internal_date))[0];
        if (row) return { at: row.internal_date, subject: row.subject, threadId: row.thread_id };
        const api = apis()[0], at = api ? await lastContactFor(api, email, Date.now()).catch(() => null) : null;
        return at ? { at: new Date(at).toISOString(), subject: "", threadId: "" } : null;
      },
      letter: async (id) => {
        // A thread is read by its newest message; a message by itself.
        const row = client ? [...((await inbox()) ?? [])].filter((r) => r.thread_id === id || r.id === id).sort((a, b) => b.internal_date.localeCompare(a.internal_date))[0] : undefined;
        const r = client && (row || /-/.test(id)) ? await readMessage(client, row?.id ?? id).catch(() => null) : null;
        if (r?.ok) { const m = r.value; return { from: m.from_name || m.from_address, subject: m.subject, text: cleanBody(m.text ?? "") || m.snippet, at: m.internal_date }; }
        // Older than what this app holds: the whole thread, from where his mail lives, the newest message first.
        for (const api of apis()) {
          const [t] = await fullThreadsFor(api, [{ id }], 1), last = t?.messages.at(-1);
          if (t && last) return { from: last.from, subject: t.subject, ...(last.dateMs ? { at: new Date(last.dateMs).toISOString() } : {}), text: [...t.messages].reverse().map((m) => (t.messages.length > 1 ? `${m.from}, ${m.date}:\n` : "") + cleanBody(m.body)).join("\n\n") };
        }
        return row ? { from: row.from_name || row.from_address, subject: row.subject, text: row.snippet, at: row.internal_date } : null;
      },
      weather: once(async () => (readCoords() ? getWeather().catch(() => null) : readSnapshot() ?? "no place")),
      jobs: async () => (theirs ? (await theirs.overview())?.items ?? null : []),
      ...(money ? { accounts: () => money.list().catch(() => null) } : {}),
      ...(metrics ? { sleep: async () => {
        if (await hidden()) return null;
        const defs = await metrics.listDefs(), of = new Set(defs.filter((d) => d.data.presetKey === "sleep" || /^(?:hours of )?sleep\b/i.test(d.data.name)).map((d) => d.id));
        if (!of.size) return null;
        return (await metrics.listLogs()).filter((l) => of.has(l.data.metricId) && typeof l.data.value === "number").map((l) => ({ date: l.data.date, hours: l.data.value! })).sort((a, b) => a.date.localeCompare(b.date));
      } } : {}),
      ...(gym ? { workouts: async () => (await hidden()) ? null : (await gym.listWorkouts()).map((w) => ({ date: w.data.date, title: w.data.dayName })).sort((a, b) => a.date.localeCompare(b.date)) } : {}),
      left: async () => {
        const p = await profile?.get().catch(() => null), today = todayISO(), pay = (p?.template ?? "personal") !== "business" ? p?.payday : undefined;
        if (!pay) return null;
        // The same sum the Finances page shows, from the same helpers.
        const [all, bills] = await Promise.all([tasks.listTasks(), ledger ? ledger.listBills() : Promise.resolve([])]), next = paydayNext(pay, today);
        const out = activeBills(all, today).filter((b) => !b.data.done && !!b.data.due && b.data.due <= next).reduce((n, b) => n + (b.data.bill?.amount ?? 0), 0) + ledgerBillsOut(bills, next, today);
        const l = leftToSpend(pay.amount, out, setAsideTotal(p?.envelopes ?? []));
        return { amount: l.amount, short: l.short, payday: next };
      },
      ...(routine ? { kept: async (day) => protectedRangesOn(await routine.get(), day).map((r) => ({ label: r.label, start: minToHHMM(r.s), end: minToHHMM(r.e) })) } : {}),
      wrote: async (who, about) => {
        const mails = apis();
        if (!mails.length || !now.current.ai.available) return null;
        return askSaid(who, about, {
          search: async (query, cap) => (await Promise.all(mails.map(async (api) => fullThreadsFor(api, await api.searchThreads(query, cap).catch(() => []), cap)))).flat(),
          complete: (messages, system) => now.current.ai.complete(messages as { role: "user" | "assistant"; content: string }[], system, { reads: ["email"] }),
          localDay: (d) => todayISO(d), clean: cleanBody, cap: Math.max(1, Math.ceil(SENT_BODY_CAP / mails.length)),
        });
      },
    };
  }, [client, everything, learned, allChat, tasks, cats, money, ledger, profile, routine, gym, metrics]);
}
