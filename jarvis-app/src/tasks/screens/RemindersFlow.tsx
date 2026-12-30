import { useRecentlyDeleted } from "../../shared/RecentlyDeleted";
import { KIND_REMINDER } from "../../data/useDeleted";
import { useNamesPlace } from "../../shell/whereOpen";
import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { useTasks, useProfile, useNotes, useDecisions, usePeople, useSchedule, useCategories } from "../../data/NotesProvider";
import type { TaskItem } from "../TasksService";
import type { ReminderInfo, LinkedItem } from "../../notes/types";
import type { ProfileData } from "../../profile/types";
import { pageSections, pageCounts, nextOccurrence, runsOn, isDone, scheduleKindOf, type PageTab } from "../reminders";
import { catName } from "../../shared/categories";
import { todayISO } from "../grouping";
import { nowHHMM } from "../../today/todayData";
import { attemptWrite } from "../../shared/guard";
import { armTaskReminders } from "../armReminders";
import { showToast } from "../../shared/toast";
import { fmtTime } from "../../schedule/calendar";
import { titleCase } from "../../shared/casing";
import { notificationPermissionState, sendTestReminder, TEST_REMINDER_DELAY_S, type NotifyPermission } from "../../shared/notifications";
import { remindersToIcs, saveIcsFile } from "../ics";
import { displayTitle } from "../../notes/docModel";
import { SHORTCUTS } from "../../health/settings";
import RowActionSheet from "../../shared/RowActionSheet";
import RemindersPage, { type PageChrome } from "./RemindersPage";
import ReminderDetailSheet from "./ReminderDetailSheet";
import SnoozeSheet from "./SnoozeSheet";
import ReminderSettingsSheet, { DEFAULT_REMINDER_PREFS, type ReminderPrefs } from "./ReminderSettingsSheet";
import ReminderSheet from "./ReminderSheet";
import type { LinkCandidate } from "./LinkedItemSheet";

// THE REMINDERS FLOW (the reminders rebuild push E, 2026-09-15). One
// component that owns the page's data and every sheet over it, so Today
// (pushed from the strip's See All) and Life (a segment) mount the same
// thing and stay in step. Every write says what it did, and the ones that
// can be undone offer Undo on the toast.

export default function RemindersFlow({ chrome, onOpenEntity, openId, onOpened, pageless, editId, onEditDone }: {
  chrome?: PageChrome;
  onOpenEntity?: (kind: string, id: string) => void;
  /** Arrive with this reminder's details up (Today's strip, a banner). */
  openId?: string;
  onOpened?: () => void;
  /** Straight to this reminder's editor (Edit on its record), and what to do once it is saved or left. */
  editId?: string;
  onEditDone?: () => void;
  /** Mount only the sheets (detail, snooze, edit, settings, delete-confirm)
   * over whatever screen is already showing, with no Reminders Home
   * underneath and no navigation away from it. Today mounts RemindersFlow
   * this way so tapping a reminder row opens its detail in place instead of
   * swapping the whole screen for Reminders Home behind it (Dave 2026-09-15:
   * the sheet opened, but dismissing it left you on Reminders, not Today). */
  pageless?: boolean;
}) {
  useNamesPlace(pageless ? null : "reminders", 1);
  const tasks = useTasks();
  const profile = useProfile();
  const notesSvc = useNotes();
  const decisionsSvc = useDecisions();
  const peopleSvc = usePeople();
  const schedule = useSchedule();
  const categoriesSvc = useCategories();
  const today = todayISO();
  const now = nowHHMM();

  const [items, setItems] = useState<TaskItem[]>([]);
  const reloadRef = useRef<() => unknown>(() => undefined);
  // The list's last line and the Trash it opens, standing on reminders (E1, E6).
  const deleted = useRecentlyDeleted(pageless ? null : KIND_REMINDER, "Reminders", items, () => void reloadRef.current());
  const [cats, setCats] = useState<{ id: string; name: string; color: string }[]>([]);
  const [tab, setTab] = useState<PageTab>("today");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [snoozeId, setSnoozeId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ mode: "new" } | { mode: "edit"; id: string } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [notify, setNotify] = useState<ProfileData["notify"]>(undefined);
  const [perm, setPerm] = useState<NotifyPermission>("unsupported");
  const [testing, setTesting] = useState(false);
  const [linkCandidates, setLinkCandidates] = useState<LinkCandidate[]>([]);

  // The first read failed with nothing on screen (research standard, section 5 rule 18, 2026-10-19): the list drew as an empty one. It says so, with
  // Retry; a later refresh that fails keeps the reminders on screen and the next write reloads.
  const [loadFailed, setLoadFailed] = useState(false);
  const loadedRef = useRef(false);
  const reload = useCallback(async () => {
    try {
      setItems(await tasks.listTasks());
      loadedRef.current = true;
      setLoadFailed(false);
    } catch {
      if (!loadedRef.current) setLoadFailed(true);
    }
  }, [tasks]);
  reloadRef.current = reload;
  useEffect(() => {
    void reload();
    void profile.get().then((p) => setNotify(p?.notify)).catch(() => {});
    void categoriesSvc.list().then((cs) => setCats(cs.map((c) => ({ id: c.id, name: c.data.name, color: String(c.data.color ?? "") })))).catch(() => {});
    void notificationPermissionState().then(setPerm);
  }, [reload, profile, categoriesSvc]);

  // What a reminder can be about, loaded once a form is open.
  useEffect(() => {
    if (!sheet) return;
    let on = true;
    void (async () => {
      try {
        const [notes, decisions, people, events] = await Promise.all([notesSvc.listNotes(), decisionsSvc.listAll(), peopleSvc.list(), schedule.listEvents()]);
        if (!on) return;
        setLinkCandidates([
          ...items.filter((t) => !t.data.done && !t.data.reminder).map((t) => ({ type: "task" as const, id: t.id, label: t.data.text })),
          ...events.filter((e) => e.data.date >= today).map((e) => ({ type: "event" as const, id: e.id, label: e.data.title })),
          ...notes.map((n) => ({ type: "note" as const, id: n.id, label: displayTitle(n.data as { title?: string }) || "Untitled" })),
          ...decisions.map((d) => ({ type: "decision" as const, id: d.id, label: d.data.decision })),
          ...people.map((p) => ({ type: "contact" as const, id: p.id, label: p.data.name })),
          ...SHORTCUTS.map((s) => ({ type: "healthItem" as const, id: s.key, label: s.label })),
        ]);
      } catch { /* the picker lists what it has */ }
    })();
    return () => { on = false; };
    // The lists are read once per opening; the items in hand are enough.
  }, [sheet !== null]);

  useEffect(() => {
    if (!openId || items.length === 0) return;
    if (items.some((t) => t.id === openId)) setDetailId(openId);
    onOpened?.();
  }, [openId, items.length]);
  useEffect(() => { if (editId && items.some((t) => t.id === editId)) setSheet({ mode: "edit", id: editId }); }, [editId, items.length > 0]);

  const prefs: ReminderPrefs = {
    ...DEFAULT_REMINDER_PREFS,
    quietHours: !!notify?.quietHours,
    quietFrom: notify?.quietFrom ?? DEFAULT_REMINDER_PREFS.quietFrom,
    quietTo: notify?.quietTo ?? DEFAULT_REMINDER_PREFS.quietTo,
    defaultFollowUp: !!notify?.defaultFollowUp,
    privateAlerts: !!notify?.privateAlerts,
  };
  const areaName = (id: string) => (cats.find((c) => c.id === id)?.name ?? catName(id));
  const sections = pageSections(items, tab, today, now, query, areaName);
  const itemOf = (id: string | null) => (id ? items.find((t) => t.id === id) ?? null : null);

  // ---- the writes, each with its word ----
  const tick = async (id: string, done: boolean) => {
    const ok = await attemptWrite(() => (done ? tasks.tickReminder(id, today) : tasks.untickReminder(id)));
    await reload();
    if (!ok) return;
    if (done) showToast({ message: "Done · In Done for Today", actionLabel: "Undo", onAction: async () => { await attemptWrite(() => tasks.untickReminder(id)); await reload(); } });
    else showToast({ message: "Occurrence Reopened" });
  };
  const move = async (id: string, fromDate: string, toDate: string, time: string) => {
    const ok = await attemptWrite(() => tasks.moveOccurrence(id, fromDate, toDate, time));
    await reload();
    setSnoozeId(null);
    if (ok) { const t = fmtTime(time); showToast({ message: `Moved · ${toDate === today ? "Today" : toDate === addDay(today) ? "Tomorrow" : toDate}, ${t.time} ${t.ap}` }); }
  };
  const skip = async (id: string, date: string) => {
    const ok = await attemptWrite(() => tasks.skipReminderOccurrence(id, date));
    await reload();
    setDetailId(null);
    if (ok) showToast({ message: "Occurrence Skipped · The Series Continues", actionLabel: "Undo", onAction: async () => { await attemptWrite(() => tasks.restoreOccurrence(id, date)); await reload(); } });
  };
  const restore = async (id: string, date: string) => {
    const ok = await attemptWrite(() => tasks.restoreOccurrence(id, date));
    await reload();
    if (ok) showToast({ message: "Occurrence Restored" });
  };
  const pause = async (id: string, paused: boolean) => {
    const ok = await attemptWrite(() => tasks.pauseReminder(id, paused));
    await reload();
    setDetailId(null);
    if (ok) showToast({ message: paused ? "Reminder Paused · No Alerts Until You Resume" : "Reminder Resumed", actionLabel: "Undo", onAction: async () => { await attemptWrite(() => tasks.pauseReminder(id, !paused)); await reload(); } });
  };
  const keepSchedule = async (id: string) => {
    const ok = await attemptWrite(() => tasks.logReminderEvent(id, "keptSchedule"));
    await reload();
    if (ok) showToast({ message: "Kept the Schedule" });
  };
  const remove = async (id: string) => {
    const t = itemOf(id);
    setConfirmDelete(null);
    setDetailId(null);
    if (!t?.data.reminder) return;
    const kept = { text: t.data.text, reminder: t.data.reminder, category: t.data.category ?? "", due: t.data.due ?? null };
    const ok = await attemptWrite(() => tasks.deleteTask(id));
    await reload();
    if (ok) showToast({ message: "Reminder Deleted", actionLabel: "Undo", onAction: async () => { await attemptWrite(() => tasks.createReminder(kept.text, kept.reminder, kept.category, kept.due)); await reload(); } });
  };
  const exportOne = async (id: string) => {
    const t = itemOf(id);
    if (!t?.data.reminder) return;
    try {
      await saveIcsFile(remindersToIcs([{ id: t.id, text: t.data.text, reminder: t.data.reminder }], today), "jarvis-reminder.ics");
      showToast({ message: "Opening Calendar · Tap Add to Confirm" });
    } catch {
      showToast({ error: true, message: "Couldn't Hand It to Your Calendar · Try Again" });
    }
  };
  const openLinked = (link: LinkedItem) => { onOpenEntity?.(link.type === "contact" ? "person" : link.type, link.id); };
  const saveReminder = async (text: string, r: ReminderInfo, extra: { due: string | null; category: string; receipt: string }) => {
    const s = sheet;
    setSheet(null);
    if (!s) return;
    let ok = false;
    if (s.mode === "new") {
      ok = await attemptWrite(async () => !!(await tasks.createTask(text, { reminder: r, category: extra.category, due: extra.due })));
    } else {
      ok = await attemptWrite(async () => {
        await tasks.editText(s.id, text);
        await tasks.editReminder(s.id, r);
        await tasks.setDue(s.id, extra.due);
        await tasks.setCategory(s.id, extra.category);
        await tasks.logReminderEvent(s.id, "edited");
      });
    }
    await reload();
    if (s.mode === "edit" && s.id === editId) onEditDone?.();
    if (ok) {
      showToast({ message: extra.receipt });
      if (s.mode === "new") setTab(r.scheduleKind === "unscheduled" || (r.startDate && r.startDate > today) ? "upcoming" : "today");
    }
  };
  const saveSettings = async (p: ReminderPrefs) => {
    setSettingsOpen(false);
    const next = { overdue: true, events: true, goals: true, ...(notify ?? {}), ...p };
    const ok = await attemptWrite(() => profile.save({ notify: next }));
    if (ok) {
      setNotify(next);
      showToast({ message: "Reminder Settings Saved" });
      // 2026-10-04: queued banners were built under the old settings and
      // nothing re-armed them until the next foreground; this puts the flip
      // on the phone now. Native only, a no-op everywhere else.
      void armTaskReminders({ tasks, profile, categories: categoriesSvc }, today);
    }
  };
  const sendTest = async () => {
    if (testing) return;
    setTesting(true);
    const r = await sendTestReminder();
    setTesting(false);
    showToast({ message: r === "sent" ? `Test Reminder in ${TEST_REMINDER_DELAY_S} Seconds · Lock the Phone to See It` : r === "denied" ? "Notifications Are Off for HAiGEN in iOS Settings" : "Test Reminders Need the Phone App" });
  };

  const detail = itemOf(detailId);
  const snoozing = itemOf(snoozeId);
  const snoozeFrom = snoozing?.data.reminder ? occurrenceDate(snoozing.data.reminder, today, now) : today;
  const editing = sheet?.mode === "edit" ? itemOf(sheet.id) : null;

  if (deleted.page) return deleted.page;
  return (
    <>
      {!pageless && (
      <RemindersPage
        foot={deleted.line}
        chrome={chrome ?? {}}
        sections={sections}
        tab={tab}
        onTab={setTab}
        query={query}
        onQuery={setQuery}
        searchOpen={searchOpen}
        onSearchToggle={() => { setSearchOpen((v) => !v); setQuery(""); }}
        today={today}
        now={now}
        onNew={() => setSheet({ mode: "new" })}
        onSettings={() => setSettingsOpen(true)}
        onOpen={setDetailId}
        onTick={(id, done) => void tick(id, done)}
        onSnooze={setSnoozeId}
        onOpenLinked={onOpenEntity ? openLinked : undefined}
        onResume={(id) => void pause(id, false)}
        onRestore={(id, date) => void restore(id, date)}
        elsewhere={pageCounts(items, today, now)}
        onDelete={setConfirmDelete}
        loadFailed={loadFailed}
        onRetryLoad={() => { setLoadFailed(false); void reload(); }}
      />
      )}
      {detail && (
        <ReminderDetailSheet
          item={detail}
          today={today}
          now={now}
          onClose={() => setDetailId(null)}
          onOpenLinked={onOpenEntity ? openLinked : undefined}
          onComplete={(id) => { const t = itemOf(id); void tick(id, !(t?.data.reminder && isDone(t.data.reminder, today))); setDetailId(null); }}
          onSnooze={(id) => { setDetailId(null); setSnoozeId(id); }}
          onEdit={(id) => { setDetailId(null); setSheet({ mode: "edit", id }); }}
          onPause={(id, paused) => void pause(id, paused)}
          onSkip={(id, date) => void skip(id, date)}
          onKeepSchedule={(id) => void keepSchedule(id)}
          onExport={(id) => void exportOne(id)}
          onDelete={(id) => setConfirmDelete(id)}
        />
      )}
      {snoozing && (
        <SnoozeSheet title={titleCase(snoozing.data.text)} fromDate={snoozeFrom} today={today}
          onPick={(toDate, time) => void move(snoozing.id, snoozeFrom, toDate, time)} onCancel={() => setSnoozeId(null)} />
      )}
      {sheet && (
        <ReminderSheet
          mode={sheet.mode}
          initial={editing?.data.reminder ? { text: editing.data.text, reminder: editing.data.reminder, due: editing.data.due ?? null, category: editing.data.category ?? "" } : undefined}
          categories={cats}
          defaultFollowUp={prefs.defaultFollowUp}
          linkCandidates={linkCandidates}
          today={today}
          nowHHMM={now}
          onOpenLinked={onOpenEntity ? openLinked : undefined}
          onSave={(text, r, extra) => void saveReminder(text, r, extra)}
          onCancel={() => { setSheet(null); if (editId) onEditDone?.(); }}
        />
      )}
      {settingsOpen && (
        <ReminderSettingsSheet initial={prefs} native={Capacitor.isNativePlatform()} permission={perm} testing={testing}
          onSave={(p) => void saveSettings(p)} onTest={() => void sendTest()} onCancel={() => setSettingsOpen(false)} />
      )}
      {confirmDelete && (
        // A sheet's title is an 11px caps label, never two sentences (the
        // 2026-09-26 caps ruling): "Delete this reminder? What it links to
        // stays." is one Title Case phrase now (2026-10-05).
        <RowActionSheet title="Delete This Reminder, Not What It Links to" onCancel={() => setConfirmDelete(null)}
          actions={[{ label: "Delete Reminder", destructive: true, onPick: () => void remove(confirmDelete) }]} />
      )}
    </>
  );
}

function addDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + 1, 12);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

// The occurrence a snooze is about: today's when it runs today and is not
// done, otherwise the next one.
function occurrenceDate(r: ReminderInfo, today: string, now: string): string {
  if (scheduleKindOf(r) !== "timed") return today;
  if (runsOn(r, today) && !isDone(r, today)) return today;
  return nextOccurrence(r, today, now)?.date ?? today;
}
