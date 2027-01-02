import { useRecentlyDeleted } from "../shared/RecentlyDeleted";
import RowActionSheet from "../shared/RowActionSheet";
import { recordReads } from "../ai/whatItSees";
import { useSaysSpot } from "../shell/lastPlace";
import { mayRead, type SeeKey } from "../ai/aiGate";
import { getAIReads } from "../ai/levelStore";
import { KindGlyph } from "../shared/anatomy";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePeople, useNotes, useCategories, useTasks, useSchedule, useHealth, useOptionalProjects, useOptionalDecisions, useOptionalGoals } from "../data/NotesProvider";
import { loadMailSnapshot } from "../messages/home";
import { titleCase as titleCaseMail } from "../shared/casing";
import { loadLinks } from "../messages/threadLink";
import { linksOf } from "../decisions/types";
import { openWith as openWithPerson, reminderAtLabel, type MentionItem } from "./mentions";
import { todayISO } from "../tasks/grouping";
import { ENTITY_PERSON, type Person } from "./types";
import { unfilePerson, refilePerson, type UnfiledFromPerson } from "./unfile";
import { linksBackWords } from "../data/trash";
import { useFreshLists } from "../data/useFreshLists";
import { needsAdversarialReview, extractEmailFromNotes } from "./views";
import type { SheetCategoryOpt } from "./screens/PersonSheet";
import PeopleListPage from "./screens/PeopleListPage";
import PersonDetail from "./screens/PersonDetail";
import CallPrepSheet from "./CallPrepSheet";
import MessageDraftSheet from "./MessageDraftSheet";
import { useAI } from "../ai/useAI";
import PersonSheet, { type PersonDraft } from "./screens/PersonSheet";
import { usePushDepth } from "../shared/pushNav";
import { parseContactsFile, parseContactsCSV, csvMapping, type CsvMapping } from "./importContacts";
import ContactCompareSheet from "./screens/ContactCompareSheet";
import { planImport, mergeReview, draftFrom, planFacts, summaryLine, describe, type MatchPlan } from "./importMatch";
import { readBack, readBackLine, readBackFacts, byCause, COLUMN_CHOICES, intakeStamp, type ReadBack } from "./intakeReview";
import { lineCase, capAfterNumber } from "../shared/casing";
import HeadMenu from "../shared/HeadMenu";

import { repairCandidates, applyFindings, cleanupCandidates, type NoteFinding } from "./repairNotes";
import { showToast } from "../shared/toast";
import { sendThisOnce } from "../ai/sendOnce";
import { attemptWrite } from "../shared/guard";
import { createPortal } from "react-dom";
// S6-Q40 (2026-09-05): "a person's card cannot reach their email." Last
// Talked and the gone-quiet check-in draft already exist -- CategoryDetail's
// Family/area pages compute and offer both -- this card just never read
// them. Same functions, same silent-degrade rule (no Google session or no
// email means the row is simply not there).
import { useOptionalGoogle } from "../connections/google/GoogleSession";
import { lastContactFor, agoLabel, isQuiet, checkinPrompt } from "./lastContact";
import { useOptionalAIContext } from "../ai/useAIContext";
import { voiceToText } from "../ai/context";
import { noDashes } from "../ai/suggestions";
import { RecordDoor } from "../core/recordViews";

type Sheet = { kind: "closed" } | { kind: "new" } | { kind: "edit"; id: string };

// BRAIN-F-24 (2026-09-05): what the message is about, in the item's own
// words. Facts only, from the row the tap came from: no invented plan, no
// guess about why it is still open.
function aboutOf(m: MentionItem): string {
  return m.kind === "task"
    ? `the open task "${m.title}"${m.sub ? `, due ${m.sub}` : ""}`
    : `the upcoming "${m.title}"${m.sub ? ` on ${m.sub}` : ""}`;
}

export default function PeopleFlow({ onBack, openId: initialOpenId, openNonce, onOpenConsumed, onOpenNote, onOpenItem, onOpenTriage }: { onBack: () => void; openId?: string;
  // BRAIN-F-04 (2026-09-05): the shell's one-shot shape (shell/intents.ts).
  // This id used to be read once per mount and cleared only by a bottom-tab
  // tap, so backing out of a person, leaving Contacts and tapping Contacts
  // again opened them straight back up. The effect below consumes it.
  openNonce?: number; onOpenConsumed?: () => void;
  onOpenNote?: (id: string) => void; onOpenItem?: (kind: string, id: string) => void;
  // Brain Manual v1 triage: the Contacts list's "Continue Sorting" entry.
  // Absent when PeopleFlow is reached from anywhere but the Brain tab.
  onOpenTriage?: () => void }) {
  const people = usePeople();
  const notesSvc = useNotes();
  const catsSvc = useCategories();
  const [list, setList] = useState<Person[]>([]);
  const reloadRef = useRef<() => unknown>(() => undefined);
  // The list's last line and the Trash it opens, standing on contacts (E1, E6).
  const deleted = useRecentlyDeleted("person", "Contacts", list, () => void reloadRef.current());
  const [categories, setCategories] = useState<SheetCategoryOpt[]>([]);
  useEffect(() => {
    let on = true;
    catsSvc.list().then((cs) => { if (on) setCategories(cs.map((c) => ({ id: c.id, name: c.data.name, color: c.data.color }))); });
    return () => { on = false; };
  }, [catsSvc]);
  const [openId, setOpenId] = useState<string | null>(initialOpenId ?? null);
  // A CONTACT IS READ IN THE ONE SHEET FIRST (his pick, detail B: a task, an event or a person is read in one sheet, and Edit goes on to
  // its page). The list was the last place a person opened a page of their own at a tap. A link from anywhere else still lands on the page.
  const [peek, setPeek] = useState<string | null>(null);
  // The person whose page is open, for a return to it (shell/lastPlace.ts).
  useSaysSpot("person", openId);
  // UP-ATH-07 (2026-09-06): who Say It to Someone actually reaches, so the
  // person's own card says the one fact the health module knows about them.
  // The required hook, same as usePeople above it: this flow already throws
  // without a full NotesProvider, so there is no thinner tree to guard for
  // (PLUMB-F-19 retired the optional one for exactly that reason). The READ
  // is still best-effort: a card that cannot say it simply does not.
  const healthSvc = useHealth();
  const [trustedAdultId, setTrustedAdultId] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void healthSvc.getTrustedAdult()
      .then((ta) => { if (on) setTrustedAdultId(ta?.data.personId ?? null); })
      .catch(() => {});
    return () => { on = false; };
  }, [healthSvc]);
  // BRAIN-F-04: open on the id whenever it arrives, including a repeat of the
  // same person (the nonce), then tell the shell it is spent.
  useEffect(() => {
    if (!initialOpenId) return;
    setOpenId(initialOpenId);
    onOpenConsumed?.();
     
  }, [initialOpenId, openNonce]);
  const [linkedNotes, setLinkedNotes] = useState<{ id: string; title: string; category: string }[]>([]);
  const [sheet, setSheet] = useState<Sheet>({ kind: "closed" });
  const [prepOpen, setPrepOpen] = useState(false);
  // BRAIN-F-24 (2026-09-05): the sheet takes what the message needs to say;
  // null means closed, an empty object means the plain Message row (a natural
  // check-in), and `about` is set when a Still Open row opened it.
  const [msg, setMsg] = useState<{ about?: string; reads?: SeeKey[] } | null>(null);
  /** What each open thing is about, for the switches on What It Sees. */
  const stillReads = useRef(new Map<string, SeeKey[]>());
  const ai = useAI();
  // B1: the open work and the time still ahead that name this person. Loaded
  // only while a card is open, because it is a property of THAT person and
  // not of the list.
  const tasksSvc = useTasks();
  const schedSvc = useSchedule();
  const [still, setStill] = useState<MentionItem[]>([]);
  // C-60 / C-61 (Astra, 2026-09-12): the projects this person is on (a task
  // filed under a project with their name, or a thread of theirs linked to
  // one), the decisions attached to them, and the promises he made them.
  const projectsSvc = useOptionalProjects();
  const decisionsSvc = useOptionalDecisions();
  const [personProjects, setPersonProjects] = useState<{ id: string; title: string; next?: string | null }[]>([]);
  const [decided, setDecided] = useState<{ id: string; decision: string; createdAt: string }[]>([]);
  // THE GOALS THEIR WORK IS UNDER (People handoff, 2026-09-16: "Goals:
  // relevant people and connected projects"). Derived through the projects
  // they are on, which is the only honest link the app has: a person is not
  // attached to a goal directly, their work is. No progress figures -- the
  // handoff says not to invent them, and a goal's progress is a fact about
  // the goal, not about this person's part in it.
  const goalsSvc = useOptionalGoals();
  const [personGoals, setPersonGoals] = useState<{ id: string; title: string; via: string }[]>([]);
  const [promises, setPromises] = useState<{ threadId: string; text: string; due?: string }[]>([]);

  // ONE list, everyone (the Inner Circle / Adversarial lists were removed
  // 2026-08-03; the facts they claimed to organize live on each person).
  // The first read failed with nothing on screen (research standard, section 5 rule 18, 2026-10-19): the page said "No One Here Yet" to a person with
  // contacts. It says what could not be read and offers Retry; a later refresh that fails keeps the list on screen.
  const [loadFailed, setLoadFailed] = useState(false);
  const loadedRef = useRef(false);
  const reload = useCallback(async () => {
    try {
      setList(await people.list());
      loadedRef.current = true;
      setLoadFailed(false);
    } catch {
      if (!loadedRef.current) setLoadFailed(true);
    }
  }, [people]);
  reloadRef.current = reload;

  useEffect(() => { void reload(); }, [reload]);
  // UP-PLAT-06 (2026-09-06): a person edited on another device repaints here.
  useFreshLists([ENTITY_PERSON], reload);

  // Fetch notes linked to the open person for the Linked Notes section.
  useEffect(() => {
    setPrepOpen(false); // a different person is a different call
    setMsg(null);
    if (!openId) { setLinkedNotes([]); return; }
    let on = true;
    notesSvc.notesLinkedTo(openId).then((n) => { if (on) setLinkedNotes(n); });
    return () => { on = false; };
  }, [openId, notesSvc]);

  const current = openId ? list.find((p) => p.id === openId) ?? null : null;

  // B1: what is still open with this person. Best effort and additive; a
  // failure here leaves the card exactly as it was before.
  const currentName = current?.data.name;
  // UP-MIND-10 (2026-09-05): the id, so a task filed off this person's own
  // email counts even when their first name is one the matcher refuses to
  // guess at.
  const currentId = current?.id;
  // ONE PERSON, EVERY NAME YOU CALL THEM: a task that says "call Mom" is
  // about Linda Fisher, and the matcher can only know that if it is handed
  // the alias. Joined for the dependency list, which takes primitives.
  const currentAliases = (current?.data.aliases ?? []).join("\u0000");
  useEffect(() => {
    if (!currentName) { setStill([]); return; }
    let on = true;
    void (async () => {
      try {
        const [ts, evs] = await Promise.all([tasksSvc.listTasks(), schedSvc.listEvents()]);
        if (!on) return;
        stillReads.current = new Map([...ts.map((t) => [t.id, recordReads(t.data, "tasks")] as const), ...evs.map((e) => [e.id, recordReads(e.data, "schedule")] as const)]);
        setStill(openWithPerson(
          // UP-CORE-17 (2026-09-05): with the id, a task he FILED under this
          // person counts whatever its wording, so the card lists the work
          // the name matcher was right to refuse to guess at. UP-MIND-10
          // widens the same match to tasks born from this person's email.
          { id: currentId, name: currentName, aliases: currentAliases ? currentAliases.split("\u0000") : [] },
          // The reminder's own time, formatted here because this screen's
          // data comes pre-resolved and mentions.ts holds no formatter.
          ts.map((t) => ({
            id: t.id, text: t.data.text, done: t.data.done, due: t.data.due ?? null, personId: t.data.personId,
            ...(t.data.reminder ? { reminderAt: reminderAtLabel(t.data.reminder.time) } : {}),
          })),
          evs.map((e) => ({ id: e.id, title: e.data.title, date: e.data.date, start: e.data.start, location: e.data.location })),
          todayISO(),
        ));
      } catch { if (on) setStill([]); }
    })();
    return () => { on = false; };
  }, [currentName, currentId, currentAliases, tasksSvc, schedSvc]);

  useEffect(() => {
    if (!currentId) { setPersonProjects([]); setDecided([]); setPromises([]); setPersonGoals([]); return; }
    let on = true;
    void (async () => {
      try {
        const [ts, prs, ds, gs] = await Promise.all([
          tasksSvc.listTasks(),
          projectsSvc ? projectsSvc.list() : Promise.resolve([]),
          decisionsSvc ? decisionsSvc.list() : Promise.resolve([]),
          goalsSvc ? goalsSvc.list() : Promise.resolve([]),
        ]);
        if (!on) return;
        const links = loadLinks();
        const snap = loadMailSnapshot();
        const theirThreads = new Set(snap.threads.filter((t) => t.personId === currentId).map((t) => t.id));
        const linkedProjectIds = new Set(Object.entries(links).filter(([tid, l]) => l.type === "project" && theirThreads.has(tid)).map(([, l]) => l.id));
        const taskProjectIds = new Set(ts.filter((t) => t.data.personId === currentId && t.data.projectId).map((t) => t.data.projectId!));
        const live = prs.filter((p) => p.data.status !== "done" && (linkedProjectIds.has(p.id) || taskProjectIds.has(p.id)));
        setPersonProjects(live.map((p) => {
          const next = ts.find((t) => t.data.projectId === p.id && !t.data.done);
          return { id: p.id, title: p.data.title, next: next?.data.text ?? null };
        }));
        // A goal reached through a project they are on, and it says WHICH
        // project, so the link is visible rather than asserted.
        const goalVia = new Map<string, string>();
        for (const pr of live) {
          if (pr.data.goalId && !goalVia.has(pr.data.goalId)) goalVia.set(pr.data.goalId, pr.data.title);
        }
        setPersonGoals(gs
          .filter((g) => goalVia.has(g.id))
          .map((g) => ({ id: g.id, title: g.data.title, via: goalVia.get(g.id)! })));
        setDecided(ds.filter((d) => linksOf(d.data).some((l) => l.type === "person" && l.id === currentId))
          .map((d) => ({ id: d.id, decision: d.data.decision, createdAt: d.data.createdAt })));
        setPromises(snap.promises.filter((p) => p.personId === currentId).map((p) => ({ threadId: p.threadId, text: titleCaseMail(p.text), ...(p.due ? { due: p.due } : {}) })));
      } catch { if (on) { setPersonProjects([]); setDecided([]); setPromises([]); setPersonGoals([]); } }
    })();
    return () => { on = false; };
  }, [currentId, tasksSvc, projectsSvc, decisionsSvc, goalsSvc]);

  // C-61: Add Task on a promise writes the task with the person on it and
  // the row leaves; the same write the Today notice makes.
  const addPromiseTask = async (p: { threadId: string; text: string; due?: string }) => {
    const ok = await attemptWrite(() => tasksSvc.createTask(p.text, { due: p.due ?? null, fromThread: p.threadId, ...(currentId ? { personId: currentId } : {}) }));
    if (!ok) return;
    setPromises((cur) => cur.filter((x) => x.threadId !== p.threadId));
    showToast({ message: "Added to Tasks" });
  };

  // LAST TALKED (S6-Q40): one cached Gmail lookup for whichever person is
  // open, the same derivation CategoryDetail already runs per row. Cleared
  // on every person change first, so a stale ago-label from the last card
  // never flashes on the next one while the lookup is in flight.
  const google = useOptionalGoogle();
  const gatherCtx = useOptionalAIContext();
  // UP-MIND-23 (2026-09-05): the writing voice plus what is linked to THIS
  // person, gathered here because the sheet owns no services (its own law).
  // Empty until it resolves, which is the plain prompt, never a broken one.
  // Brain Manual v1: the sheet drafts texts, so voice samples ride along
  // (isDraft) and retrieval keys off what the message is about.
  const [msgVoice, setMsgVoice] = useState("");
  useEffect(() => {
    if (!msg || !current) { setMsgVoice(""); return; }
    let live = true;
    void gatherCtx({ personId: current.id, personName: current.data.name }, { message: msg.about ?? "", isDraft: true })
      .then((c) => (c ? voiceToText(c, { styleRule: false, channel: "text" }) : ""))
      .catch(() => "")
      .then((v) => { if (live) setMsgVoice(v); });
    return () => { live = false; };
     
  }, [msg, current?.id]);
  const currentEmail = current?.data.email;
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  useEffect(() => {
    setLastMs(null);
    const api = google?.api();
    if (!api || !currentEmail) return;
    let on = true;
    lastContactFor(api, currentEmail, Date.now()).then((ms) => { if (on) setLastMs(ms); });
    return () => { on = false; };
  }, [currentEmail, google]);
  const nowMs = Date.now();
  const quiet = lastMs != null && isQuiet(lastMs, nowMs);
  // The ago alone. Gone quiet is a state, and the card says it in the
  // Colour Key's amber on this same value (and in the Check In pill), not as
  // a second fact joined on with a dot (§AM, R5 and R6).
  const lastTalked = lastMs != null ? lineCase(agoLabel(lastMs, nowMs)) : undefined; // "3 Days Ago", never "3 Days ago" (2026-10-05)

  // The check-in draft (2026-08-10's checkinPrompt, reused verbatim): drafts
  // a short, warm reopening line in the user's own voice and hands it to the
  // mail app via mailto. Nothing sends without the user hitting send there.
  // AI unavailable = a blank compose, still useful, never an error.
  const checkIn = async () => {
    const email = current?.data.email;
    if (!email || checkingIn) return;
    setCheckingIn(true);
    try {
      let body = "";
      if (ai.available) {
        // A contact in a private area asks first, each time; his Cancel opens nothing (fine:96; ai/sendOnce.ts).
        if (!(await sendThisOnce(current!.data))) return;
        const voice = await gatherCtx().then((c) => (c ? voiceToText(c, { channel: "email" }) : "")).catch(() => "");
        const prompt = checkinPrompt(current!.data.name, lastMs != null && mayRead(getAIReads(), "email") ? agoLabel(lastMs, Date.now()) : "a while ago", voice);
        body = noDashes((await ai.complete([{ role: "user", content: prompt.user }], prompt.system, { tier: "write", reads: [] })).trim());
      }
      window.location.href = "mailto:" + email + (body ? "?body=" + encodeURIComponent(body) : "");
    } catch {
      window.location.href = "mailto:" + email;
    } finally {
      setCheckingIn(false);
    }
  };

  const pushCls = usePushDepth(current ? 1 : 0);
  const editing = sheet.kind === "edit" ? list.find((p) => p.id === sheet.id) : undefined;

  const onSave = async (d: PersonDraft) => {
    // The roles key is shared with Brain triage (string entries): the sheet
    // edits per-area roles only, so the triage strings ride along untouched.
    const keptTriageRoles = (editing?.data.roles ?? []).filter((r): r is string => typeof r === "string");
    const mergedRoles = [...d.roles, ...keptTriageRoles];
    const facts = {
      aliases: d.aliases.length ? d.aliases : undefined,
      relationship: d.relationship || undefined,
      roles: mergedRoles.length ? mergedRoles : undefined,
      birthday: d.birthday || undefined,
      notes: d.notes || undefined,
      color: d.color,
      email: d.email || undefined,
      phone: d.phone || undefined,
      register: d.register,
      categoryIds: d.categoryIds.length ? d.categoryIds : undefined,
    };
    // BRAIN-F-09 (2026-09-05): this was the one save on the card with no
    // guard at all, so a dropped connection threw here, the sheet's Saving
    // latch never let go, and nothing said a word. The sheet stays open on a
    // failure (with the typing still in it) and closes only once the write
    // landed; the boolean is what unlatches the button.
    const ok = await attemptWrite(async () => {
      if (sheet.kind === "new") {
        // New people are always plain contacts; every fact is what the user
        // set in the sheet, nothing is inferred from where they tapped Add.
        // Brain Manual v1: added by hand is already sorted (Dave 2026-09-28).
        await people.create({ name: d.name, group: "contacts", ...facts, triageState: "sorted", source: "manual" });
      } else if (sheet.kind === "edit") {
        await people.update(sheet.id, { name: d.name, ...facts });
      }
    });
    if (!ok) return false;
    setSheet({ kind: "closed" });
    await reload();
    return true;
  };

  // Adversarial legacy review (consent-first): the flag now changes how the
  // app WRITES to a real person, so nobody gets flagged silently.
  // BRAIN-F-12 (2026-09-05): both writes were unguarded, so a failed one left
  // the review row exactly as it was with nothing said, and the clear even
  // announced a move that had not happened.
  const confirmFlag = async (p: Person) => {
    const ok = await attemptWrite(() => people.update(p.id, { ...p.data, flagged: true }));
    if (!ok) return;
    await reload();
  };
  const clearFlag = async (p: Person) => {
    const ok = await attemptWrite(() => people.update(p.id, { ...p.data, flagged: false, group: "contacts" }));
    if (!ok) return;
    await reload();
    showToast({ message: p.data.name + " Moved to Contacts" });
  };
  // B10/B12 (2026-08-23): this was the worst one in the audit. Deleting a
  // person removed the contact AND every fact recorded about them, with no
  // guard, no toast, and no undo. The row simply stopped existing.
  // From the edit form, the contact's sheet or its row's menu, the one way (31 December 2026): the last two offered no delete at all.
  const [deleting, setDeleting] = useState<string | null>(null);
  const onDelete = async (keptId: string) => {
    const kept = list.find((x) => x.id === keptId)?.data;
    // The unfiling the comment below assumed away: Undo repairs a deleted
    // person's links only because the recreate reuses their id. A delete
    // that is never undone leaves every task's personId, and every decision
    // attached to them, pointing at a row that is gone -- the same
    // unresolved-pointer defect unfileArea (categories/unfile.ts) fixes for
    // areas. Linked Notes are left alone: NotesFlow already marks a gone
    // connection target instead of pretending it is live (HMN-F-18).
    let unfiled: UnfiledFromPerson = { tasks: [], decisions: [] };
    const ok = await attemptWrite(async () => {
      unfiled = await unfilePerson(keptId, tasksSvc, decisionsSvc);
      await people.remove(keptId);
    });
    if (!ok) return; // the sheet stays open rather than closing over a failure
    setSheet({ kind: "closed" });
    setOpenId(null);
    await reload();
    if (!kept) return;
    showToast({
      message: kept.name + " Deleted",
      actionLabel: "Undo",
      // BRAIN-F-13 (2026-09-05): back under the SAME id. A new id left the
      // card standing with its Linked Notes empty and any decision attached
      // to them showing no attachment, because both link by person id.
      onAction: () => void (async () => {
        await attemptWrite(() => people.create(kept, keptId));
        // The links go back by the Trash's own rule, and what came back is said (M050; data/trash.ts).
        let links = "";
        await attemptWrite(async () => { links = linksBackWords(await refilePerson(keptId, unfiled, tasksSvc, decisionsSvc)); });
        if (links) showToast({ message: `Contact Restored \u00b7 ${links}` });
        await reload();
      })(),
    });
  };

  // Contact import (Dave 2026-07-30), rebuilt on the matching ladder (People
  // handoff, 2026-09-16). The old preview deduped by lowercase NAME and
  // SKIPPED whatever matched, which lost two things silently: a contact whose
  // details had changed was never updated, and a genuine second "John Smith"
  // was dropped and never created. planImport answers who each row is, and
  // this only reports and applies what it decided. See importMatch.ts.
  const [importPlan, setImportPlan] = useState<{ plan: MatchPlan; bad: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  const [importedSoFar, setImportedSoFar] = useState(0);
  const [importError, setImportError] = useState<string | null>(null);
  // A same-name row waits here until it is answered. Keyed by position in the
  // review list; the answer is either a person to merge into or "new".
  const [reviewAt, setReviewAt] = useState(0);
  // A CSV WHOSE HEADERS THIS PARSER CANNOT READ IS NOT A DEAD END (People
  // handoff, 2026-09-16: "CSV needs a field mapping preview"). It used to
  // report the file as unreadable and stop; now the columns are shown with
  // the parser's own guess beside each, and the user says which is which.
  // Only for CSV: a vCard's fields are named by the format itself.
  const [mapping, setMapping] = useState<{ text: string; headers: string[]; field: CsvMapping["field"]; ask?: number[] } | null>(null);
  // THE INTAKE REVIEW (26 December 2026, people/intakeReview.ts). The file as it was read: its name and words, the day the phone says it
  // was last changed, the columns as they were taken, and what was read back from it. Held only while the sheet is up.
  const [file, setFile] = useState<{ name: string; text: string; changed?: number; field?: CsvMapping["field"] } | null>(null);
  const [back, setBack] = useState<ReadBack | null>(null);
  const [resolved, setResolved] = useState<Record<number, string>>({});
  // Both values side by side before two contacts become one (fine:86).
  const [comparing, setComparing] = useState<{ index: number; person: Person } | null>(null);

  // ONE FILLED RED PER FILE. The import sheet and the column-mapping sheet
  // are mutually exclusive, but the law counts what is written and it is
  // right to: two `btn btn-primary` in one file is a second filled red the
  // next reader has to reason about. One button, told what it is.
  const Primary = ({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) => (
    <button className="btn btn-primary btn-block" disabled={disabled} onClick={onClick}>{label}</button>
  );

  const answerReview = (index: number, answer: string) => {
    setResolved((r) => ({ ...r, [index]: answer }));
    // Straight on to the next unanswered one, so a file with several is a
    // run of taps rather than a hunt.
    setReviewAt((i) => i + 1);
  };

  const startPlan = (parsed: ReturnType<typeof parseContactsFile>, read: ReadBack | null = null) => {
    setBack(read);
    setReviewAt(0);
    setResolved({});
    setImportError(null);
    setMapping(null);
    setImportPlan({ plan: planImport(list, parsed), bad: false });
  };

  const onImportFile = async (file: File) => {
    const text = await file.text();
    const parsed = parseContactsFile(file.name, text);
    setFile({ name: file.name, text, changed: file.lastModified });
    if (parsed.length > 0) { startPlan(parsed, readBack(file.name, text, parsed)); return; }
    // Nothing came back. A CSV that has columns has a mapping problem, not a
    // parse failure, and the handoff asks for those to be told apart.
    const guess = csvMapping(text);
    if (guess && guess.headers.length) {
      setImportPlan(null);
      setImportError(null);
      setMapping({ text, headers: guess.headers, field: guess.field });
      return;
    }
    setImportPlan({ plan: { create: [], update: [], unchanged: 0, review: [] }, bad: true });
  };

  const applyMapping = () => {
    if (!mapping) return;
    const parsed = parseContactsCSV(mapping.text, mapping.field);
    setFile((f) => ({ name: f?.name ?? "contacts.csv", text: mapping.text, changed: f?.changed, field: mapping.field }));
    startPlan(parsed, readBack("contacts.csv", mapping.text, parsed, mapping.field));
  };
  // ONE QUESTION PER COLUMN NOBODY COULD PLACE. The file read; some of its columns hold something and went nowhere. The sheet asks about
  // those and no others, each starting on Keep as Reference only once he opens it: until he does, they are left as they were, not read.
  const askColumns = () => {
    if (!file || !back?.notRead.length) return;
    const read = csvMapping(file.text);
    const base: CsvMapping["field"] = file.field ?? read?.field ?? {};
    const headers = read?.headers ?? [];
    setImportPlan(null);
    setMapping({ text: file.text, headers, field: { ...base }, ask: back.notRead.map((c) => c.index) });
  };

  const runImport = async () => {
    if (!importPlan || importing) return;
    const { plan } = importPlan;
    setImporting(true);
    setImportedSoFar(0);
    setImportError(null);
    // Everything the review answered, folded into the two real piles.
    const creates = [...plan.create];
    const updates = plan.update.map((u) => ({ id: u.person.id, patch: u.patch }));
    plan.review.forEach((r, i) => {
      const answer = resolved[i];
      if (!answer) return;              // unanswered rows are simply not acted on
      if (answer === "new") { creates.push(r.contact); return; }
      const person = r.candidates.find((c) => c.id === answer);
      if (person) updates.push({ id: person.id, patch: mergeReview(person, r.contact) });
    });
    // THREE DATES ON WHAT CAME FROM THE FILE: the file's own day where the phone gave one, the day it came in, and today, the day he
    // confirmed it by this tap. A person the file changed nothing about is not written, so keeps the dates it had.
    const today = todayISO();
    const stamped = (before?: Person) => intakeStamp(today, file?.changed, before?.data.intake);
    for (const u of updates) u.patch = { ...u.patch, intake: stamped(list.find((p) => p.id === u.id)) };
    const total = creates.length + updates.length;
    let done = 0;
    try {
      // Updates first: they are one write each and they cannot fail halfway
      // through a batch the way a chunked create can.
      for (const u of updates) {
        await people.update(u.id, u.patch);
        setImportedSoFar(++done);
      }
      const CHUNK = 100;
      for (let i = 0; i < creates.length; i += CHUNK) {
        await people.createMany(creates.slice(i, i + CHUNK).map((c) => ({ ...draftFrom(c), intake: stamped() })));
        done = updates.length + Math.min(creates.length, i + CHUNK);
        setImportedSoFar(done);
      }
      setImporting(false);
      setImportPlan(null);
      await reload();
      showToast({ message: summaryLine(creates.length, updates.length, plan.unchanged) });
    } catch {
      setImporting(false);
      setImportError(`Stopped at ${done} of ${total} · Saved so far · Tap to finish`);
      await reload();
    }
  };

  // THE NUMBERS ALREADY SITTING IN NOTES (People handoff, 2026-09-16). The
  // parser that put them there is fixed, which does nothing for the contacts
  // already in the app. These are offered one at a time and never applied on
  // the app's own say-so: a run of digits in a note can be an order number or
  // a door code, and only the person who wrote it knows which.
  //
  // "Not one" has to STICK, or the same wrong guess is back on the next
  // render and the offer becomes noise to scroll past. It is a per-viewer
  // convenience, so it lives in localStorage rather than on the record: being
  // wrong about it costs a dismissed row coming back, never data.
  const SKIP_KEY = "jarvis.people.repairskip.v1";
  const readSkips = (): string[] => {
    try { return JSON.parse(localStorage.getItem(SKIP_KEY) ?? "[]") as string[]; } catch { return []; }
  };
  const [skipped, setSkipped] = useState<string[]>(readSkips);
  const skipRepair = (personId: string, value: string) => {
    const next = [...new Set([...skipped, personId + "|" + value])];
    setSkipped(next);
    try { localStorage.setItem(SKIP_KEY, JSON.stringify(next.slice(-500))); } catch { /* private mode */ }
  };
  const repairs = repairCandidates(list)
    .map((c) => ({ ...c, findings: c.findings.filter((f) => !skipped.includes(c.id + "|" + f.value)) }))
    .filter((c) => c.findings.length > 0);

  // THE SAME NUMBER, WRITTEN TWICE (Dave 2026-09-16: "On every contact page
  // it still has their number under notes as well. Delete that"). The old
  // import wrote it onto its own line in the notes blob, and the repair
  // offer stays silent once the field holds it too, so the duplicate has no
  // way out. One tap clears every one of them, with one Undo that puts every
  // note back exactly as it was -- a bulk edit to someone's own writing is
  // not something to do without a way back.
  const dupes = cleanupCandidates(list);
  const clearDupes = async () => {
    const before = dupes.map((c) => ({ id: c.id, notes: list.find((p) => p.id === c.id)?.data.notes }));
    const ok = await attemptWrite(async () => {
      for (const c of dupes) await people.update(c.id, { notes: c.notes || undefined });
    });
    await reload();
    if (!ok) return;
    const n = dupes.length;
    showToast({
      message: lineCase(`${n} ${n === 1 ? "note" : "notes"} tidied`),
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(async () => {
          for (const b of before) await people.update(b.id, { notes: b.notes });
        });
        await reload();
      },
    });
  };

  const repairOne = async (personId: string, finding: NoteFinding) => {
    const p = list.find((x) => x.id === personId);
    if (!p) return;
    // The note is NOT in the patch: it stays exactly as written, which is the
    // whole rule. The field is filled; the sentence the user typed survives.
    const ok = await attemptWrite(() => people.update(personId, applyFindings(p.data, [finding])));
    await reload();
    if (!ok) return;
    showToast({
      message: (finding.kind === "phone" ? "Number" : "Address") + " Moved to " + p.data.name,
      actionLabel: "Undo",
      onAction: async () => {
        await attemptWrite(() => people.update(personId, {
          phone: p.data.phone, phones: p.data.phones,
          email: p.data.email, emails: p.data.emails,
        }));
        await reload();
      },
    });
  };

  // NEXT TIME WE TALK (People handoff, 2026-09-16). Undated, and they raise
  // no notification: the handoff is explicit that a talking point must not
  // schedule an alert, and a point that nags is a task, which the app already
  // has. A discussed point is kept rather than deleted, so the tick is
  // undoable and the card can still say what was covered.
  const addPoint = async (personId: string, text: string) => {
    const p = list.find((x) => x.id === personId);
    if (!p) return;
    const id = "tp" + Date.now().toString(36);
    const next = [...(p.data.talkingPoints ?? []), { id, text: text.trim() }];
    if (!await attemptWrite(() => people.update(personId, { talkingPoints: next }))) return;
    await reload();
  };
  const togglePoint = async (personId: string, pointId: string) => {
    const p = list.find((x) => x.id === personId);
    if (!p) return;
    const next = (p.data.talkingPoints ?? []).map((pt) =>
      pt.id === pointId ? { ...pt, discussed: !pt.discussed } : pt);
    if (!await attemptWrite(() => people.update(personId, { talkingPoints: next }))) return;
    await reload();
  };

  // THE MAPPING STEP. One row per column, each saying what the parser made of
  // it, each changeable. A column left as Skip is simply not read, which is
  // the honest answer for the half of an export that is empty anyway.
  // Keep as Reference stands with the rest, first, on every column (intakeReview.COLUMN_CHOICES).
  const FIELD_OPTS = COLUMN_CHOICES;
  const asked = mapping?.ask ? mapping.headers.map((_, i) => i).filter((i) => mapping.ask!.includes(i)) : mapping?.headers.map((_, i) => i) ?? [];
  const mapped = mapping ? Object.values(mapping.field) : [];
  const canMap = mapped.includes("name") || mapped.includes("first");
  const mappingEl = mapping && createPortal(
    <div className="sheet-scrim" onClick={() => setMapping(null)}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="grp"><div className="eyebrow">Which Column Is Which</div></div>
        <div className="pad-x sheet-form">
          {/* A MISSING FIELD IS NOT A PARSE FAILURE (People handoff). The file
              read fine; its headers just are not ones this parser knows. */}
          {/* The count alone: the head above already asks which column is
              which, and a second clause joined with a dot was a second fact
              in the same grey (§AM, R5 and R6). */}
          <div className="plan-sub">{mapping.ask ? capAfterNumber(lineCase(`${asked.length} ${asked.length === 1 ? "column" : "columns"} not read`)) : lineCase(`${mapping.headers.length} columns read`)}</div>
          <div className="card list-card-ruled">
            {asked.map((i) => [mapping.headers[i] ?? "", i] as const).map(([h, i]) => (
              <div className="row" key={h + i}>
                <div className="row-grow"><div className="conn-name truncate">{h || "Column " + (i + 1)}</div></div>
                <HeadMenu variant="value" ariaLabel={"What " + (h || "column " + (i + 1)) + " holds"}
                  value={mapping.field[i] ?? ""} off={!mapping.field[i]}
                  label={FIELD_OPTS.find((o) => o.value === (mapping.field[i] ?? ""))?.label ?? "Skip"}
                  options={FIELD_OPTS}
                  onPick={(v: string) => setMapping((m) => {
                    if (!m) return m;
                    const field = { ...m.field };
                    if (v) field[i] = v as CsvMapping["field"][number]; else delete field[i];
                    return { ...m, field };
                  })} />
              </div>
            ))}
          </div>
          {!canMap && <div className="input-note">Point one column at a name before this can run</div>}
        </div>
        <div className="pad-x sheet-actions">
          <Primary disabled={!canMap} onClick={applyMapping} label="Read It This Way" />
          <button className="btn btn-secondary btn-block" onClick={() => setMapping(null)}>Cancel</button>
        </div>
      </div>
    </div>,
    document.body,
  );

  const review = importPlan?.plan.review ?? [];
  const pending = review.filter((_, i) => !resolved[i]).length;
  // The cause a row stands under, with its place in that cause's own run ("Same Name, Nothing Else in Common · 2 of 3").
  const causeOf = (i: number): string => {
    const g = byCause(review).find((x) => x.at.includes(i));
    if (!g) return "";
    return g.at.length > 1 ? `${g.label} \u00b7 ${g.at.indexOf(i) + 1} of ${g.at.length}` : g.label;
  };
  const compareEl = comparing && review[comparing.index] && (
    <ContactCompareSheet person={comparing.person} contact={review[comparing.index]!.contact} onCancel={() => setComparing(null)}
      onSame={() => { answerReview(comparing.index, comparing.person.id); setComparing(null); }} />
  );
  const importEl = importPlan && createPortal(
    <div className="sheet-scrim" onClick={() => !importing && setImportPlan(null)}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="grp"><div className="eyebrow">Import Contacts</div></div>
        <div className="pad-x sheet-form">
          {importPlan.bad ? (
            // THE FAILURE AND THE FIX ARE TWO LINES, NOT ONE STRING WITH A DOT
            // IN IT (2026-10-05, the catalog hard gate): the error is the app's
            // error line, and what to do about it is the sheet's one grey.
            <>
              <div className="conn-error">Couldn't Read That File</div>
              <div className="plan-sub">Use .vcf or .csv with Names</div>
            </>
          ) : (
            <>
              {/* THE SUMMARY SAYS ALL FOUR THINGS (People handoff: "Show
                  added, updated, skipped, conflicts, and failures"). The old
                  one could only say "found" and "skipping", because skipping
                  was all it did. */}
              {/* Each pile its own fact, the separator the stylesheet's, and
                  a count with a meaning in its key colour (§AM). */}
              {/* SAID BACK FIRST (the intake review): what the file holds, counted from the file, and what of it was not read, before
                  anything is asked. A column that went nowhere is counted here and opened from the foot; it is never dropped without a word. */}
              {back && <div className="conn-name" data-readback>{readBackLine(back)}</div>}
              {back && readBackFacts(back).length > 0 && (
                <div className="facts plan-sub">{readBackFacts(back).map((t) => <span key={t} className="fact warn">{t}</span>)}</div>
              )}
              <div className="facts plan-sub">
                {planFacts(importPlan.plan, Object.keys(resolved).length).map((f) => (
                  <span key={f.text} className={"fact" + (f.tone ? " " + f.tone : "")}>{f.text}</span>
                ))}
              </div>
              {/* WHO IS COMING IN is the content, not a note under a field:
                  primary ink at the fact size, so the counts above stay the
                  sheet's one grey (§AK V5.2, 2026-09-26). */}
              {importPlan.plan.create.length > 0 && (
                <div className="plan-names">
                  {importPlan.plan.create.slice(0, 5).map((c) => c.name).join(", ")}
                  {importPlan.plan.create.length > 5 ? ` and ${importPlan.plan.create.length - 5} more` : ""}
                </div>
              )}
              {/* A SAME NAME IS NOT A MATCH. One at a time, and until it is
                  answered nothing happens to that row either way -- the old
                  code's answer was to drop the person. */}
              {pending > 0 && review[reviewAt] && !resolved[reviewAt] && (
                <div className="card list-card-ruled">
                  <div className="pad">
                    {/* A question as the title and the evidence as the one grey line, both
                        Title Case, and no sentence boundary in a rendered line
                        (it read "{name} is already a name you have" over "Same
                        name, nothing else in common. Which is this?"; 2026-10-05). */}
                    {/* GROUPED BY CAUSE: why this one is asked about stands over it with how many share that cause, and the question under it. */}
                    <div className="bp-sub" data-cause>{causeOf(reviewAt)}</div>
                    <div className="conn-name">Which One Is {review[reviewAt]!.contact.name}?</div>
                  </div>
                  {review[reviewAt]!.candidates.map((c) => {
                    const known = describe(c);
                    return (
                      <button className="row" key={c.id} onClick={() => setComparing({ index: reviewAt, person: c })}>
                        <KindGlyph kind="person" />
                        <div className="row-grow">
                          <div className="conn-name">{c.data.name}</div>
                          {known && <div className="conn-meta">{known}</div>}
                        </div>
                      </button>
                    );
                  })}
                  <button className="row-create" onClick={() => answerReview(reviewAt, "new")}>Someone New</button>
                </div>
              )}
              {/* A failure is the app's error line, not a field's quiet note:
                  in the one grey it read as a hint. */}
              {importError && <div className="conn-error">{importError}</div>}
            </>
          )}
        </div>
        <div className="pad-x sheet-actions">
          {!importPlan.bad && (importPlan.plan.create.length > 0 || importPlan.plan.update.length > 0 || Object.keys(resolved).length > 0) && (
            <Primary disabled={importing} onClick={runImport} label={importing ? `Saving ${importedSoFar}...` : "Apply"} />
          )}
          {/* The columns that went nowhere are a question he can open, in words only, between the one filled button and Cancel. */}
          {!importPlan.bad && back && back.notRead.length > 0 && (
            <button className="btn btn-secondary btn-block" disabled={importing} onClick={askColumns}>
              {capAfterNumber(lineCase(`say what ${back.notRead.length} ${back.notRead.length === 1 ? "column holds" : "columns hold"}`))}
            </button>
          )}
          <button className="btn btn-secondary btn-block" disabled={importing} onClick={() => setImportPlan(null)}>
            {importPlan.bad ? "Close" : "Cancel"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );

  const sheetEl = sheet.kind !== "closed" && (
    <PersonSheet
      mode={sheet.kind === "new" ? "new" : "edit"}
      initial={editing ? {
        ...editing.data,
        // Contact identity hid in notes for months (vCard import folded
        // EMAIL there). Surface it into the field when unambiguous; the user
        // sees it in the sheet before it saves.
        email: editing.data.email ?? extractEmailFromNotes(editing.data.notes) ?? undefined,
      } : undefined}
      categories={categories}
      onSave={onSave}
      onDelete={sheet.kind === "edit" ? () => onDelete(sheet.id) : undefined}
      onCancel={() => setSheet({ kind: "closed" })}
    />
  );

  if (current) {
    return (
      <div className={pushCls} key={"d-" + current.id}>
        <PersonDetail person={current} onEdit={() => setSheet({ kind: "edit", id: current.id })} onBack={() => setOpenId(null)} linkedNotes={linkedNotes} onOpenNote={onOpenNote}
          onCallPrep={current.data.phone ? () => setPrepOpen(true) : undefined}
          onMessage={current.data.phone ? () => setMsg({}) : undefined}
          onMessageAbout={current.data.phone ? (m) => setMsg({ about: aboutOf(m), reads: stillReads.current.get(m.id) ?? [m.kind === "task" ? "tasks" : "schedule"] }) : undefined}
          categoryNames={(current.data.categoryIds ?? []).map((id) => categories.find((c) => c.id === id)?.name).filter((n): n is string => !!n)}
          trustedAdult={trustedAdultId === current.id}
          lastTalked={lastTalked}
          quiet={quiet}
          onCheckIn={current.data.email ? () => void checkIn() : undefined}
          checkingIn={checkingIn}
          openWith={still}
          categoryColors={(current.data.categoryIds ?? []).map((id) => categories.find((c) => c.id === id)).filter((c): c is SheetCategoryOpt => !!c).map((c) => {
            // The role they hold IN this area, when one is set. Resolved here
            // like every other fact on that screen, which has no service access.
            // String entries are Brain triage roles, not per-area roles.
            const role = (current.data.roles ?? []).find((r): r is { categoryId: string; role: string } => typeof r !== "string" && r.categoryId === c.id)?.role;
            return role ? { name: c.name, color: c.color, role } : { name: c.name, color: c.color };
          })}
          onAddPoint={(text) => void addPoint(current.id, text)}
          onTogglePoint={(pid) => void togglePoint(current.id, pid)}
          projects={personProjects}
          goals={personGoals}
          onOpenGoal={onOpenItem ? (id) => onOpenItem("goal", id) : undefined}
          onOpenProject={onOpenItem ? (id) => onOpenItem("project", id) : undefined}
          decided={decided}
          onOpenDecision={onOpenItem ? (id) => onOpenItem("decision", id) : undefined}
          promises={promises}
          onAddTask={(p) => void addPromiseTask(p)}
          onOpenItem={onOpenItem ? (kind, id) => onOpenItem(kind, id) : undefined} />
        {prepOpen && (
          <CallPrepSheet
            person={current}
            linkedNotes={linkedNotes}
            onCall={async () => {
              const out = await people.logCallAttempt(current.id);
              await reload();
              return out;
            }}
            onUndoCall={async (prior) => { await attemptWrite(async () => { await people.restoreCallAttempt(current.id, prior); await reload(); }); }}
            onCaptureNote={async (text) => {
          /* THE CAPTURE WRITES THREE RECORDS AND REPORTED NONE OF THEM
             (states sweep, 2026-09-20). A note, its first block and its link
             back to the person: if the second or third threw, the sheet had
             already been told true and a half-built note stayed behind.
             attemptWrite gives the standard failure toast AND the boolean
             this handler's contract already returns. */
              let noteId: string | null = null;
              const ok = await attemptWrite(async () => {
                noteId = await notesSvc.createNote("Call with " + current.data.name, "");
                if (!noteId) throw new Error("no note");
                await notesSvc.addBlock(noteId, { type: "text", text });
                await notesSvc.addConnection(noteId, "person", current.data.name, current.id);
              });
              return ok;
            }}
            onClose={() => setPrepOpen(false)}
          />
        )}
        {msg && (
          <MessageDraftSheet person={current} ai={ai} about={msg.about} reads={msg.reads} voice={msgVoice} known={still.map((m) => m.title)} onClose={() => setMsg(null)} />
        )}
        {sheetEl}
      </div>
    );
  }

  if (deleted.page) return <div className={pushCls} key="trash">{deleted.page}</div>;
  return (
    <div className={pushCls} key="base">
      <PeopleListPage
        foot={deleted.line}
        people={list}
        pendingReview={list.filter(needsAdversarialReview)}
        onConfirmFlag={(id) => { const p = list.find((x) => x.id === id); if (p) void confirmFlag(p); }}
        onClearFlag={(id) => { const p = list.find((x) => x.id === id); if (p) void clearFlag(p); }}
        onOpen={setPeek}
        onEditPerson={(id) => setSheet({ kind: "edit", id })}
        onDeletePerson={setDeleting}
        onAdd={() => setSheet({ kind: "new" })}
        onImportFile={onImportFile}
        repairs={repairs}
        duplicateNotes={dupes.length}
        onClearDuplicateNotes={dupes.length > 0 ? () => void clearDupes() : undefined}
        onRepair={(id, f) => void repairOne(id, f)}
        onSkipRepair={skipRepair}
        onOpenTriage={onOpenTriage}
        onBack={onBack}
        loadFailed={loadFailed}
        onRetryLoad={() => { setLoadFailed(false); void reload(); }}
      />
      {sheetEl}
      {importEl}{compareEl}
      {mappingEl}
      {peek && <RecordDoor open={{ kind: "person", id: peek }} onClose={() => setPeek(null)}
        // DELETE STANDS LAST, as on every other kind (31 December 2026). Edit goes on to the contact's own page (detail B).
        personActions={(p) => [{ label: "Delete Contact", icon: "trash", onRun: () => setDeleting(p.id) }]}
        onEdit={(r) => { setPeek(null); if (r.kind === "person") setOpenId(r.id); else onOpenItem?.(r.kind, r.id); }} />}
      {deleting && <RowActionSheet title={`Delete ${list.find((p) => p.id === deleting)?.data.name ?? "This Contact"}?`} onCancel={() => setDeleting(null)}
        actions={[{ label: "Delete Contact", destructive: true, onPick: () => { const id = deleting; setDeleting(null); void onDelete(id); } }]} />}
    </div>
  );
}
