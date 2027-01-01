import { useCallback, useEffect, useRef, useState } from "react";
import { useOptionalSchedule } from "../data/NotesProvider";
import { addDays, occursOn } from "../schedule/calendar";
import { Mail, Clock, CalendarClock, CornerUpLeft, CalendarCheck, BellRing, PenLine, CalendarPlus, ShieldAlert, Share, Send, Wallet, Copy, CircleSlash, FileText } from "../shared/icons";
import NoticeCard from "./NoticeCard";
import { showToast } from "../shared/toast";
import { saidAway } from "../shared/noticeAway";
import { haptics } from "../shared/haptics";
import {
  loadMailSnapshot, mailNotices, residualLine, loadDismissed, dismissNotice, setDismissed, findThread,
  type MailKind, type MailNotice, type NoticeFact, type DayEvent,
} from "../messages/home";
import type { NotificationActionKind } from "../messages/mailContracts";
import { BUSY_LABEL } from "../messages/notificationActions";
import type { MailActionResult } from "../messages/executeMailAction";
import { copyPromised } from "../messages/clipboard";
import type { MailAct } from "../messages/mailAct";

// What taking an act answers: the receipt, how to take it back, and for a bill
// whose thread is already in Money, the offer to update it instead. `held`
// means nothing was done, so the notice stays where it is (a refusal with its
// reason, or an offer waiting on an answer). `offer.run` resolves with the
// line to say once it is answered.
export interface MailActResult {
  receipt: string;
  undo?: () => Promise<void>;
  held?: true;
  offer?: { label: string; run: () => Promise<string> };
}
import EvidenceChip from "../messages/EvidenceChip";
import Dictate from "../shared/Dictate";
import { spokenInto } from "../shared/useDictation";
import { loadSnoozes, snoozeNotice, sleepingNow, snoozeChoices } from "../messages/snoozeNotice";
import { quickAnswers } from "../messages/quickAnswers";
import { removeTodaySend } from "../messages/todayOutbox";
import { HOLD_SECONDS } from "../messages/outbox";
import { dayPhrase } from "../money/bills";
import { loadNudgeCounts } from "../messages/escalate";
import { lineCase } from "../shared/casing";

// Email on the home page, rebuilt (Dave 2026-08-20). The count is gone; what
// is left is the work itself. See messages/home.ts for the reasoning.
//
// U1/U2/U3 (2026-08-20): the card does the work too. A reply or a nudge is
// drafted here, on the card, and sent from here. Before this the card told
// him which email needed him and then sent him somewhere else to deal with
// it, which is the same trip the old count line made him take.
//
// Two of the four kinds finish HERE with a task. The other two now finish
// here with a message. Opening the thread stays available and is what happens
// when anything at all goes wrong.

const ICON: Record<MailKind, React.ReactNode> = {
  deadline: <CalendarClock className="ic" />,
  reply: <CornerUpLeft className="ic" />,
  promised: <Clock className="ic" />,
  nudge: <Mail className="ic" />,
  meeting: <CalendarCheck className="ic" />,
  chase: <BellRing className="ic" />,
  draft: <PenLine className="ic" />,
  act: <CalendarPlus className="ic" />,
  // A notification's own glyph is the one for its action (ACTION_ICON); this is
  // the View Email one, for a notice with no action we can vouch for.
  notify: <Mail className="ic" />,
};

// EXHAUSTIVE OVER THE ACTIONS (2026-09-29): a new kind cannot ship without a
// glyph, because the type will not compile until it has one.
const ACTION_ICON: Record<NotificationActionKind, React.ReactNode> = {
  grant_access: <ShieldAlert className="ic" />,
  open_share: <Share className="ic" />,
  accept_invite: <CalendarCheck className="ic" />,
  sign: <PenLine className="ic" />,
  track: <Send className="ic" />,
  add_travel: <CalendarPlus className="ic" />,
  fill_form: <FileText className="ic" />,
  fix_payment: <Wallet className="ic" />,
  copy_code: <Copy className="ic" />,
  unsubscribe: <CircleSlash className="ic" />,
};

/** The label while a notice's action is being carried out. Never says done. */
function busyLabel(n: MailNotice): string {
  if (n.kind === "meeting") return "Booking…";
  if (n.kind === "notify") return n.notification ? BUSY_LABEL[n.notification.kind] : "Opening…";
  return "Writing…";
}
export interface MailDraft { text: string; sending: boolean }

// A NOTICE'S LINE, DRAWN WITH THE KEY (§AM R6, R8, 2026-09-26). A bill's
// amount, a deadline and a wait's age each mean something, so the notices
// that carry them hand back facts rather than a sentence, and they are drawn
// the way the Today bill card draws its bill: separate .fact spans, the dot
// between them the stylesheet's, the amount a white <b>, the day or the age
// in the key's colour. One colour per line (K.3), the same rule the shared
// facts line keeps: the first toned fact keeps its tone, a date rides past.
//
// THE WRAPPING FORM (2026-09-27, the audit leftover: "From App Store Team"
// could never show whole next to a day fact, and this line's job is to show
// every fact). With `wrap`, the spans go straight into the card's own
// .conn-meta, which is the settled wrapping pattern: it wraps (.notice-card-wrap,
// two lines at most) and the stylesheet draws each separator as the LEADING dot
// of the fact after it, clipped away when that fact starts a line, so a wrapped
// line never ends in a dot pointing at nothing (2026-10-05). The tones are the
// same either way.
function NoticeFacts({ facts, wrap = false, dueDay = false }: { facts: NoticeFact[]; wrap?: boolean; dueDay?: boolean }) {
  const list = facts.filter((f) => f.text.trim() || f.num);
  if (list.length === 0) return null;
  let toned = false;
  const spans = list.map((f, i) => {
    // A BILL'S DAY IS ITS DUE DATE, AND A DUE DATE IS AMBER (the lead's D4, 2026-10-05: "due amber ... a date that is the due
    // date"; the review: "SUNDAY" drawn as a grey small cap on a bill due Sunday). dayTone gives a day more than a day off the
    // neutral small-caps date, which is right for an event's day and wrong for the day a bill is DUE; late stays red.
    const kind = f.tone === "date" && dueDay ? "warn" : f.tone;
    const tone = kind === "date" ? "date" : kind && !toned ? kind : undefined;
    if (tone && tone !== "date") toned = true;
    return (
      <span key={i} className={"fact" + (tone ? " " + tone : "")}>
        {f.text}{f.text && f.num ? " " : ""}{f.num && <b>{f.num}</b>}
      </span>
    );
  });
  if (wrap) return <>{spans}</>;
  return (
    <div className="facts">
      {spans}
    </div>
  );
}

// A NOTICE WHOSE MOMENT HAS COME (ROW-ACTIONS-SPEC section 3, Dave 2026-10-05): the one that is LATE, whose fact wears the
// key's red. It quietly shows its one verb as text on the row, the same verb as the swipe. Everything else stays clean: a
// reply to someone, a deadline today (amber: its verb is the swipe, and a word on the row would take 70px of a 240px column
// and wrap "Complete Your Enrollment"), a bill next week, an event on Wednesday.
const isDue = (n: MailNotice): boolean => !!n.facts?.some((f) => f.tone === "red");

export default function MailNotices({
  today,
  nowHHMM,
  onAddTask,
  onOpenThread,
  onOpenDraft,
  onOpenEmail,
  onEmptyChange,
  onResidualChange,
  onClearAllChange,
  onDraft,
  onSend,
  onTakeMeeting,
  onTakeAct,
  onDelete,
  onNotificationAction,
  max = 3,
}: {
  today: string;
  nowHHMM: string;
  // Returns true when the task actually landed, so the receipt never claims
  // a save that failed.
  // Pick 26: the thread rides along, so the task can inherit what its
  // siblings from the same conversation were filed under.
  onAddTask: (text: string, due?: string, threadId?: string) => Promise<boolean>;
  onOpenThread?: (threadId: string) => void;
  // "Finish It" on an unsent draft. Separate from onOpenThread because a
  // draft with no thread has no thread to open.
  onOpenDraft?: (draftId: string) => void;
  onOpenEmail?: () => void;
  // Told to the parent so the section head can disappear with the content.
  onEmptyChange?: (empty: boolean) => void;
  // WAVE 4, DUPLICATE DOORS (2026-08-29). The residual line at the foot of
  // this band is a button to the inbox, and so was "Open Inbox" on the band's
  // head one component up -- byte-identical handlers, both on screen whenever
  // the band had anything in it. The head cannot see this component's state,
  // so it is reported, in the same shape as onEmptyChange.
  onResidualChange?: (has: boolean) => void;
  // CLEAR ALL IS THE HEAD'S (Dave 2026-10-05, locked: section-level actions live in the section head, never under a
  // card). The head is Today's, so the band reports the one action it has: a stable function that clears every notice
  // shown, or null when there is nothing to clear in bulk (from two up; at one it would only repeat the card's own
  // dismiss). Same shape as onEmptyChange.
  onClearAllChange?: (clear: (() => void) | null) => void;
  // U1/U3: draft a reply or a nudge for this notice. Empty string means the
  // model gave us nothing usable, and the card says so rather than offering
  // a blank message to send over his name.
  onDraft?: (n: MailNotice) => Promise<string>;
  // U1/U2/U3: send it. Returns true only on a real send.
  // TODAY-F-06 (2026-09-05): the id of the HELD send, or null if it never
  // made the queue. A boolean could not be undone.
  onSend?: (n: MailNotice, body: string) => Promise<string | null>;
  // N1: book the slot, accept it in writing, and block the time. One tap for
  // what is otherwise three decisions.
  // Returns the receipt to show, or null when nothing was booked. A string
  // rather than a boolean because the booking is the only thing that knows
  // whether the acceptance reply actually sent.
  onTakeMeeting?: (threadId: string) => Promise<string | null>;
  // Dave 2026-08-25: the appointment, the bill, the package. Returns the
  // receipt to show and, when the write can be taken back, how to take it
  // back. null means nothing landed, and the card says so rather than
  // claiming a save.
  onTakeAct?: (a: MailAct, threadId: string) => Promise<MailActResult | null>;
  // Trashes the mail itself (2026-08-26, Dave: "I should be able to delete
  // from here"). Dismiss, above, only ever hid the card; the email stayed
  // in the inbox and this notice reappeared the next time the snapshot
  // refreshed. null means no account could be resolved for the thread.
  onDelete?: (n: MailNotice) => Promise<{ ok: boolean; undo?: () => Promise<void> } | null>;
  // 2026-09-29: the tap on a notification (Grant Access, Sign, Track, Copy
  // Code...). It MUST be called synchronously from the tap, because the page
  // it opens has to open inside the gesture. It never rejects; the result says
  // what really happened (see messages/executeMailAction.ts). Absent, a
  // notification notice opens its thread.
  onNotificationAction?: (n: MailNotice) => Promise<MailActionResult>;
  max?: number;
}) {
  const [hidden, setHidden] = useState<string[]>(() => loadDismissed(today));
  const [snoozed, setSnoozed] = useState<Record<string, string>>(() => loadSnoozes(today));
  const [done, setDone] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, MailDraft>>({});
  const [busy, setBusy] = useState<string | null>(null);
  // A link that would not open, exactly as validated, offered as Copy Link.
  const [fallbacks, setFallbacks] = useState<Record<string, string>>({});
  const draftRef = useRef<HTMLTextAreaElement | null>(null);
  // Dictation into the open draft (spokenInto): one draft is spoken into at a time.
  const spokenBase = useRef<string | null>(null);
  // UP-MIND-07 (2026-09-05): today and tomorrow, for the collision clause on
  // a deadline the sender put a clock on. Optional provider on purpose: with
  // no schedule the deadline reads exactly as it did before, never an
  // apology about not knowing.
  const scheduleSvc = useOptionalSchedule();
  const [dayEvents, setDayEvents] = useState<DayEvent[]>([]);
  useEffect(() => {
    if (!scheduleSvc) return;
    let live = true;
    const tomorrow = addDays(today, 1);
    void scheduleSvc.listEvents()
      .then((evs) => {
        if (!live) return;
        const out: DayEvent[] = [];
        for (const day of [today, tomorrow]) {
          for (const e of evs) {
            if (!occursOn(e.data, day)) continue;
            out.push({ title: e.data.title, date: day, start: e.data.start, ...(e.data.end ? { end: e.data.end } : {}) });
          }
        }
        setDayEvents(out);
      })
      .catch(() => { /* no calendar read, no clause: the deadline still shows */ });
    return () => { live = false; };
  }, [scheduleSvc, today]);

  // LAW 1 (Dave 2026-08-29): HANDLED HAS TO OUTLIVE THE TAB.
  //
  // `done` was in-memory only, while a mere swipe-dismiss was persisted for
  // the day. That is exactly backwards -- acting on a card is the strongest
  // possible evidence the card is finished -- and it meant switching tabs
  // (AppShell remounts each flow by key) brought back a reply he had already
  // sent, until the Messages tab happened to rewrite the snapshot. The
  // snapshot is the slow, 36-hour-stale part of this system; the record of
  // what he did today is the fast part, so the fast part wins.
  //
  // Rides the same day-keyed store dismissals already use: tomorrow's inbox
  // is a new question and nothing here carries over.
  const markDone = (key: string) => {
    setDone((d) => (d.includes(key) ? d : [...d, key]));
    setHidden(dismissNotice(key, today));
  };
  // Undo path: the write was rolled back, so the card is owed its place back.
  const unmarkDone = (key: string) => {
    setDone((d) => d.filter((k) => k !== key));
    setHidden((h) => setDismissed(h.filter((k) => k !== key), today));
  };

  const snap = loadMailSnapshot();
  const asleep = sleepingNow(snoozed, nowHHMM);
  // The nudges already sent ride in, so a wait's age wears the rung the
  // rail gives the same thread (one nudge direct, two firm), not the clock's.
  // Asked for everything, cut to `max` here, so the band knows how many
  // notifications did not fit and See All can say so (residualLine).
  const everything = mailNotices(snap, today, new Date(), Math.max(max, 50), [...hidden, ...done, ...asleep], dayEvents, loadNudgeCounts());
  const notices = everything.slice(0, max);
  const residual = residualLine(
    snap,
    notices.map((n) => n.threadId),
    everything.slice(max).filter((n) => n.kind === "notify").map((n) => n.threadId),
  );
  // Reported from an EFFECT, never during render: telling a parent to set
  // state while rendering is how a render loop starts.
  const isEmpty = notices.length === 0 && !residual;
  useEffect(() => { onEmptyChange?.(isEmpty); }, [isEmpty, onEmptyChange]);
  useEffect(() => { onResidualChange?.(!!residual); }, [residual, onResidualChange]);
  // The bulk clear reads what is on screen at the moment it is tapped, through a ref, so the function the head holds
  // never changes and never needs re-reporting while the notices come and go.
  const clearRef = useRef<() => void>(() => {});
  clearRef.current = () => {
    haptics.selection();
    const was = hidden;
    const keys = notices.map((n) => n.key);
    setHidden(setDismissed([...was, ...keys], today));
    showToast({
      message: keys.length + " Cleared", // 2026-10-05: the word after a number is Title Case too ("45 Min").
      actionLabel: "Undo",
      // The list AS IT WAS, written back in one go. Removing the keys one at a time would be the same thing said less
      // safely, and would drift if a dismiss landed in between.
      onAction: () => setHidden(setDismissed(was, today)),
    });
  };
  const clearAll = useCallback(() => clearRef.current(), []);
  const canClearAll = notices.length > 1;
  useEffect(() => {
    onClearAllChange?.(canClearAll ? clearAll : null);
    return () => onClearAllChange?.(null);
  }, [canClearAll, clearAll, onClearAllChange]);
  const choices = snoozeChoices(nowHHMM);

  const canWrite = !!onDraft && !!onSend;
  // No Write Back on anything nobody can answer, and none on a notification:
  // its button is its own action.
  const writable = (n: MailNotice) => canWrite && !n.noReply && (n.kind === "reply" || n.kind === "nudge" || n.kind === "chase");

  const finish = (n: MailNotice, message: string) => {
    markDone(n.key);
    setDrafts((d) => { const x = { ...d }; delete x[n.key]; return x; });
    showToast({ message });
  };

  // A NOTIFICATION'S TAP. The handler is invoked in the same tick as the tap so
  // a page it opens is opened inside the gesture. What comes back is the truth:
  // only a finished job clears the notice, and an opened page never does.
  const notify = (n: MailNotice) => {
    if (!n.notification || !onNotificationAction) { onOpenThread?.(n.threadId); return; }
    if (busy === n.key) return; // a second tap while the first is working is not a second action
    haptics.selection();
    setBusy(n.key);
    void onNotificationAction(n).then((res) => {
      setBusy(null);
      if (res.fallbackUrl) setFallbacks((f) => ({ ...f, [n.key]: res.fallbackUrl! }));
      else setFallbacks((f) => { if (!(n.key in f)) return f; const x = { ...f }; delete x[n.key]; return x; });
      if (res.settled) {
        markDone(n.key);
        showToast({
          message: res.message,
          ...(res.undo ? { actionLabel: "Undo", onAction: () => { void res.undo!().then((ok) => { if (ok) unmarkDone(n.key); else showToast({ error: true, message: "Couldn't Take It Back" }); }); } } : {}),
        });
      } else {
        showToast({
          message: res.message,
          ...(res.undo ? { actionLabel: "Undo", onAction: () => { void res.undo!().then((ok) => showToast({ ...(ok ? {} : { error: true }), message: ok ? "Taken Back" : "Couldn't Take It Back" })); } } : {}),
        });
      }
      if (res.openThread) onOpenThread?.(n.threadId);
    });
  };

  const act = (n: MailNotice) => {
    if (n.kind === "notify") { notify(n); return; }
    // BEFORE n.task, because a dated commitment is more specific than a task.
    // An appointment reminder that also names a deadline would otherwise land
    // as a to-do about an appointment instead of the appointment.
    if (n.act && onTakeAct) {
      haptics.selection();
      setBusy(n.key);
      void (async () => {
        const done = await onTakeAct(n.act!, n.threadId);
        setBusy(null);
        if (!done) {
          showToast({ error: true, message: "Couldn't Add It · Opening the Thread" });
          onOpenThread?.(n.threadId);
          return;
        }
        // Held: nothing was written. A refusal says what is missing and an
        // offer waits for its answer; either way the notice stays, and it is
        // spent only when the offer is taken.
        if (done.held) {
          showToast(
            {
              message: done.receipt,
              ...(done.offer ? { actionLabel: done.offer.label, onAction: () => { void done.offer!.run().then((m) => { markDone(n.key); showToast({ message: m }); }, () => showToast({ error: true, message: "Couldn't Save It \u00b7 Nothing Was Changed" })); } } : {}),
            },
            done.offer ? 12000 : 5000,
          );
          return;
        }
        // Undo is not politeness here. This is the only card that writes to
        // the schedule without opening anything, so the wrong one has to be
        // one tap from gone, in the same place the receipt appears.
        markDone(n.key);
        setDrafts((d) => { const x = { ...d }; delete x[n.key]; return x; });
        showToast({
          message: done.receipt,
          ...(done.undo ? { actionLabel: "Undo", onAction: () => { void done.undo!(); unmarkDone(n.key); } } : {}),
        });
      })();
      return;
    }
    if (n.task) {
      haptics.selection();
      void (async () => {
        const ok = await onAddTask(n.task!.text, n.task!.due, n.threadId);
        // A tap that produced nothing used to say nothing (2026-08-25). The
        // act path beside this one already tells you and offers the thread.
        if (!ok) {
          showToast({ error: true, message: "Couldn't Add It · Opening the Thread" });
          onOpenThread?.(n.threadId);
          return;
        }
        finish(n, lineCase("Added to your tasks" + (n.task?.due ? " · Due " + dayPhrase(n.task.due, today) : "")));
      })();
      return;
    }
    if (n.kind === "meeting" && onTakeMeeting) {
      haptics.selection();
      setBusy(n.key);
      void (async () => {
        // The receipt comes back FROM the booking, because only the booking
        // knows whether the reply went out. This used to print "Booked and
        // replied" over the top of the handler's own "Couldn't send the
        // reply", in the same tick, and the toast holds one message.
        const receipt = await onTakeMeeting(n.threadId);
        setBusy(null);
        if (receipt) finish(n, receipt);
        else {
          showToast({ error: true, message: "Couldn't Book It · Opening the Thread" });
          onOpenThread?.(n.threadId);
        }
      })();
      return;
    }
    if (writable(n)) { void write(n); return; }
    // A draft opens the DRAFT. The thread view is read-only and the unsent
    // words are only ever loaded by openDraft.
    if (n.draftId && onOpenDraft) { onOpenDraft(n.draftId); return; }
    onOpenThread?.(n.threadId);
  };

  // U1/U3: draft it here. A failure is never silent and never fabricated: the
  // card says the draft did not come back and offers the thread instead.
  const write = async (n: MailNotice) => {
    if (drafts[n.key] || busy) return;
    haptics.selection();
    setBusy(n.key);
    try {
      const text = (await onDraft!(n)).trim();
      if (!text) {
        showToast({ error: true, message: "Couldn't Draft That One · Opening It Instead" });
        onOpenThread?.(n.threadId);
        return;
      }
      setDrafts((d) => ({ ...d, [n.key]: { text, sending: false } }));
    } finally {
      setBusy(null);
    }
  };

  // Same shape as onTakeAct just above it: a real receipt, undo where the
  // mutation supports one, and the card only clears on a confirmed success
  // so a failed trash never quietly disappears from Today while sitting
  // untouched in Gmail.
  const remove = (n: MailNotice) => {
    if (!onDelete) return;
    haptics.selection();
    setBusy(n.key);
    void (async () => {
      const done = await onDelete(n);
      setBusy(null);
      if (!done || !done.ok) {
        showToast({ error: true, message: "Couldn't Delete It · Still in Your Inbox" });
        return;
      }
      markDone(n.key);
      setDrafts((d) => { const x = { ...d }; delete x[n.key]; return x; });
      showToast({
        message: "Deleted · In Trash 30 Days",
        ...(done.undo ? { actionLabel: "Undo", onAction: () => { void done.undo!(); unmarkDone(n.key); } } : {}),
      });
    })();
  };

  // TODAY-F-06 (2026-09-05): "Quick-reply chips and Send: one tap, a real
  // email, no undo, 'Reply sent' before anything is sent." A chip is one tap
  // with no confirm, and the toast said "Reply sent" at the moment the
  // message went into a 12-second hold that no screen rendered and nothing
  // could cancel: a brush of the thumb sent an email over his name with no
  // way back. The hold was always there; this is the affordance S2-2 never
  // built. The toast tells the truth about what is happening and stays for
  // the whole hold, and Undo pulls the message back out of the queue and
  // puts the card back on Today.
  const send = async (n: MailNotice, body: string) => {
    if (!body.trim()) return;
    haptics.selection();
    setDrafts((d) => ({ ...d, [n.key]: { text: body, sending: true } }));
    const id = await onSend!(n, body.trim());
    if (!id) {
      setDrafts((d) => ({ ...d, [n.key]: { text: body, sending: false } }));
      showToast({ error: true, message: "Couldn't Send · Nothing Was Lost" });
      return;
    }
    markDone(n.key);
    setDrafts((d) => { const x = { ...d }; delete x[n.key]; return x; });
    showToast({
      message: "Sending in " + HOLD_SECONDS + "s",
      actionLabel: "Undo",
      onAction: () => { removeTodaySend(id); unmarkDone(n.key); },
    }, HOLD_SECONDS * 1000);
  };

  // EMPTINESS IS THE COMPONENT'S OWN FACT (2026-08-21). Email now sits under
  // its own head on Today, and a head with nothing under it is exactly the
  // dead-end surface the catalog bans. Rather than let the parent guess at
  // this rule and drift from it, the component reports it.
  const empty = notices.length === 0 && !residual;
  if (empty) return null;

  return (
    <>
      {/* Law 3E (2026-08-22): the band's summary sentence is gone. "One
          needs an answer and someone has been waiting 59 days on you" was a
          paragraph ABOUT the rows sitting directly above the rows; the rows
          say it themselves now, in one line each. */}
      {/* ONE CARD (Dave 2026-09-01: "Go with pic 1. Apply that everywhere.
          My issue with the glass is when it's stacked and not together").
          The band wore one card per mail, each its own height. It wears
          the same grouped card Your Move wears: rows together, hairlines
          between, the verbs in one column. The rows are uniform (two
          lines, one each for sender and subject) because a grouped list
          is a list of rows, and rows share a shape. */}
      {notices.length > 0 && <div className="card stream-card">
      {notices.map((n) => {
        const draft = drafts[n.key];
        const loading = busy === n.key;
        // U2: the quick answers this thread already has. One tap is a whole
        // reply; nothing here is a fragment he has to finish.
        const thread = findThread(snap, n.threadId, n.account);
        const chips = n.kind === "reply" && canWrite && !n.noReply ? quickAnswers(thread?.replies) : [];
        return (
          <NoticeCard
            key={n.key}
            /* Card, never vrow (2026-08-22). A mail notice's title is a
               SENDER, which is any length the world chooses, and its sub is
               a subject. On a 390px row the two shared one line with the
               capsule and Dave's phone rendered "nikestrength H… Missi…":
               two fragments carrying less than one whole sender. Stacked,
               the sender owns its line and the fact sits under it in the
               same card footprint. The vrow stays for producers whose sub
               is a short fused datum (Slid 3d, 9h ago), which is what the
               one-line contract was written for. */
            form="card"
            // Stacked (Dave 2026-08-25): sender over subject, never fused
            // onto one line.
            //
            // A ROW OF THE BAND, NOT A CARD WITH A BUTTON (Dave 2026-10-05, locked: "Clean rows, no pills anywhere"; the
            // review: three capsules took 90px of a 326px row, so "Dental Cleaning" became "Dental Clea..." and "Looks
            // Like Wednesday" became "Looks Like Wedne..."). The verb is the swipe, the long press and, once its moment
            // has come, one quiet word (`due`); the tap opens the thread. With no capsule the words get the width, and
            // the grey line WRAPS (two lines, then it ends) instead of cutting what it says: Dave 2026-09-26, "let
            // titles wrap before they truncate", and the 2026-09-27 audit leftover for the facts, now every notice's.
            asRow
            uniform={false}
            wrap
            // ...and while its verb is working, the row says so in the same quiet word (Writing, Booking), since
            // the capsule that used to carry the busy label is gone.
            due={isDue(n) || loading}
            icon={n.notification ? ACTION_ICON[n.notification.kind] : ICON[n.kind]}
            tone={n.tone}
            title={n.title}
            sub={draft ? undefined : n.facts ? <NoticeFacts facts={n.facts} wrap dueDay={n.act?.verb === "bill"} /> : lineCase(n.sub)}
            // ONE-WORD VERBS (ruled 2026-09-01, "the email row": one fixed
            // action column, one-word verbs, so the column aligns with or
            // without a chip). "Draft It" is "Draft"; Reply stays Reply.
            // The two that keep their object (Add Task, Add Bill) do so
            // because the verb alone would not say what it makes.
            action={{
              label: loading
                ? busyLabel(n)
                : writable(n) && !draft ? (n.kind === "reply" ? "Write Back" : n.action) : n.action,
              onClick: () => act(n),
            }}
            // U4: "not right now" is not "not today". A snooze names a time
            // and the notice comes back once, at that time.
            alt={choices[0] ? {
              label: choices[0].label,
              onClick: () => { haptics.selection(); setSnoozed(snoozeNotice(n.key, choices[0]!.at, today)); },
            } : undefined}
            onDismiss={() => { haptics.selection(); setHidden(dismissNotice(n.key, today)); saidAway(() => unmarkDone(n.key), "Dismissed"); }}
            onDelete={onDelete ? () => remove(n) : undefined}
            onOpen={onOpenThread ? () => onOpenThread(n.threadId) : undefined}
            foot={
              <>
                {/* UP-MIND-12 (2026-09-05): the card can show the sentence
                    the claim came from. Only when there IS one: a claim the
                    model could not quote exactly renders as it always did,
                    with no chip and nothing to tap. */}
                {n.evidence && !draft && (
                  <div className="row mail-chips">
                    <EvidenceChip
                      className="chip"
                      label="Why"
                      evidence={n.evidence}
                      onOpenSource={onOpenThread ? () => onOpenThread(n.threadId) : undefined}
                    />
                  </div>
                )}
                {fallbacks[n.key] && (
                  /* row-tap: the page would not open, so the exact validated link is offered to copy; the card body still opens the thread */
                  <div className="row mail-chips">
                    <button
                      className="chip chip-act"
                      onClick={(e) => {
                        e.stopPropagation();
                        const url = fallbacks[n.key]!;
                        void copyPromised(url).then(
                          // 2026-10-05: Title Case, like every other line the app writes ("Link copied" was the one lowercase toast here).
                          () => showToast({ message: "Link Copied" }),
                          () => showToast({ error: true, message: "Couldn't Copy · Nothing on Your Clipboard" }),
                        );
                      }}
                    >Copy Link</button>
                  </div>
                )}
                {chips.length > 0 && !draft && (
                  /* row-tap: quick-answer chip strip under the card; the card body opens the thread */
                  <div className="row mail-chips">
                    {chips.map((c) => (
                      <button key={c} className="chip chip-act" onClick={(e) => { e.stopPropagation(); void send(n, c); }}>{c}</button>
                    ))}
                  </div>
                )}
                {draft && (
                  <div className="mail-draft" onClick={(e) => e.stopPropagation()}>
                    {/* His words before they go out over his name. Editable,
                        because a draft you cannot change is a draft you have
                        to leave the page to fix. */}
                    <textarea
                      ref={draftRef}
                      className="mail-draft-text"
                      aria-label={n.kind === "nudge" ? "Nudge" : "Reply"}
                      value={draft.text}
                      disabled={draft.sending}
                      onChange={(e) => { spokenBase.current = null; setDrafts((d) => ({ ...d, [n.key]: { ...draft, text: e.target.value } })); }}
                    />
                    {/* row-tap: verbs line under the draft (Send, Discard, Open It); sending stays button-only */}
                    <div className="row mail-draft-acts">
                      {/* UP-MIND-26 (2026-09-05): the card's draft is his
                          words before they go out over his name, so it is
                          exactly the field worth speaking into. */}
                      <Dictate target={draftRef} onText={(words, final) => setDrafts((d) => {
                        const cur = d[n.key];
                        return cur ? { ...d, [n.key]: { ...cur, text: spokenInto(spokenBase, cur.text, words, final) } } : d;
                      })} />
                      <button className="pill-act" disabled={draft.sending} onClick={() => void send(n, draft.text)}>
                        {draft.sending ? "Sending…" : "Send"}
                      </button>
                      {/* 2026-10-05: the two quiet verbs are capsules, the Capsule (section AL), not bare tap-red words beside the Send capsule. */}
                      <button className="quiet-action" disabled={draft.sending} onClick={() => setDrafts((d) => { const x = { ...d }; delete x[n.key]; return x; })}>
                        Discard
                      </button>
                      {onOpenThread && (
                        <button className="quiet-action" disabled={draft.sending} onClick={() => onOpenThread(n.threadId)}>Open It</button>
                      )}
                    </div>
                  </div>
                )}
              </>
            }
          />
        );
      })}
      </div>}

      {/* CLEAR ALL IS ON THE BAND'S HEAD (Dave 2026-10-05, locked). It hung under this card (Dave 2026-08-26), which put a
          section-level action inside the section's body; the head is where the other one lives (Open Inbox), and the
          band reports the function up (onClearAllChange). Above the residual line it never was a fact about: residual
          is the threads NOT shown here, which Clear All does not touch. */}

      {/* The rest of the inbox is a receipt: it reports, it does not ask.
          §AM (2026-09-26): it said "· Nothing urgent" after the count, a dot
          typed into the line and a claim this component cannot back: the
          residual is every thread that needs him minus the ones shown, and
          a card cut by the cap or swiped away for the day is still in it. */}
      {residual && (
        <button data-receipt className="receipt-line" onClick={onOpenEmail}>
          <span className="rl-t">{residual}</span>
          <span className="chev" />
        </button>
      )}
    </>
  );
}
