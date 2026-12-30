import { useCallback, useEffect, useMemo, useState } from "react";
import { useCategories, useProfile, useTasks } from "../data/NotesProvider";
import LargeTitleNav from "../shared/LargeTitleNav";
import { readHealthSettings, updateHealthSettings } from "../health/settings";
import { Capacitor } from "@capacitor/core";
import { armTaskReminders } from "../tasks/armReminders";
import { DEFAULT_QUIET_FROM, DEFAULT_QUIET_TO } from "../tasks/reminders";
import { todayISO } from "../tasks/grouping";
import { DEFAULT_ALLOW, rememberAlertRules, rulesOf, type AlertKind } from "../shared/alertRules";
import { QUIET_NOT_REACHED, syncQuietRule, type QuietSync } from "../push/quietRule";
import { readPingKinds, setPingKind, type PingHow, type PingKind, type PingKinds } from "../push/pingKinds";
import { supabase } from "../auth/supabaseClient";
import type { RpcClient } from "../substrate/agentClient";
import { LineGlyph, type LineIcon } from "../shared/lineIcons";
import { applyAlertRules, requestNotificationPermission, notificationPermissionState, sendTestReminder, TEST_REMINDER_DELAY_S, type NotifyPermission } from "../shared/notifications";
import { focusField, Head, Card, Switch, Foot, Menu, Row } from "./kit";
import { morningTime, setMorningTime } from "../tasks/quickReminder";
import { fmtTime } from "../schedule/calendar";
import { showToast } from "../shared/toast";
import { attemptWrite } from "../shared/guard";
import { useAccessToken } from "../data/NotesProvider";
import { currentStatus, enableWebPush, disableWebPush, sendTestAlert, testArrival, phoneBoard, resubscribeIfNeeded, reasonFor, switchLocked, type PhoneBoard, type WebPushStatus } from "../shared/webPush";

// WHY THE SWITCH IS LOCKED, AS A META LINE (2026-10-05, Dave "I am sick of
// this"). shared/webPush.reasonFor is written for a toast: sentences, and for
// "denied" a middle dot baked into the string. Drawn straight into the row's
// grey line it broke §AM F3 (the separator is the stylesheet's, never a typed
// character) and the casing rule (every grey line is Title Case). The toast
// keeps reasonFor; the row says the same thing in one short Title Case fragment.
const WEB_META: Partial<Record<WebPushStatus, string>> = {
  "no-sw": "Not Supported in This Browser",
  "not-standalone": "Needs the Home Screen App",
  "no-push": "Needs iOS 16.4 or Newer, from the Home Screen",
  "denied": "Blocked in Phone or Browser Settings",
  "no-key": "Alerts Aren't Ready on This Phone Yet",
};
const webMeta = (status: WebPushStatus): string | undefined => WEB_META[status];

/** What a test alert came to, in the toast's words. Seconds to one decimal: it is a time he can feel, not a lab number. */
export function arrivalToast(a: { state: string; ms: number | null }): { error: boolean; message: string } {
  if (a.state === "got") return { error: false, message: a.ms === null ? "Arrived on This Phone" : `Arrived on This Phone in ${(Math.max(a.ms, 100) / 1000).toFixed(1)} Seconds` };
  if (a.state === "failed") return { error: true, message: "The Test Alert Could Not Be Sent · Turn Alerts Off and On" };
  if (a.state === "sent" || a.state === "waiting") return { error: true, message: "Sent · This Phone Has Not Confirmed It Yet" };
  return { error: false, message: "Test Alert Sent · Lock the Phone to See It" };
}

/** The last day's alerts to his phones, in a line: how many arrived out of how many were owed, and the usual time. Counted off each phone's
 *  own receipt, so "arrived" is never a guess. Nothing owed in the day draws nothing. */
export function boardLine(b: PhoneBoard | null): { value: string; meta: string | undefined } | null {
  if (!b || b.pings + b.missed < 1) return null;
  const owed = b.pings + b.missed;
  const secs = (ms: number) => (Math.max(ms, 100) / 1000).toFixed(1);
  return { value: `${b.got} of ${owed} Arrived`, meta: b.p50_ms === null ? undefined : b.p95_ms === null || b.got < 2 ? `Usually ${secs(b.p50_ms)} Seconds` : `Usually ${secs(b.p50_ms)} Seconds · Slowest ${secs(b.max_ms ?? b.p95_ms)}` };
}

// THE NOTE UNDER THE ALERTS ROW SAYS ONLY WHAT THE ROW DOES NOT (2026-10-05, the round 2 review: "Add JARVIS to Your Home
// Screen First" on the row and the same instruction in full, in italics, an inch below it, on the first card of the page).
// Where the switch is locked the row's grey line already names the state, so the note carries the one thing the row has no
// room for (the steps, or the way out) and nothing for a state the row has said whole. The three states that have a working
// switch (off, on) keep their sentence, because the row has nothing to say there; each is one sentence with no typed dot.
// An empty string draws no note at all.
// 2026-10-12 (V14): the web note never claims what web push does not deliver. Email connection alerts go only to the
// iPhone app (api/_incidentWorker.ts sends by Apple push to registered phones and never by web push), so the note says
// where they arrive instead of promising them here.
export function webNote(status: WebPushStatus | null): string {
  if (status === null) return "";
  if (status === "off") return "Turn on Alerts on This Phone and iOS will ask to allow notifications";
  if (status === "on") return "HAiGEN alerts arrive on this phone";
  if (status === "not-standalone") return "Tap Share, then Add to Home Screen, then open HAiGEN from there";
  if (status === "denied") return "Turn them on under Notifications, HAiGEN in iOS Settings";
  return "";
}

/** Every kind of ping the server sends him, in the drawing's order and words. */
const BUZZES: { kind: PingKind; label: string; icon: LineIcon }[] = [
  { kind: "message", label: "A Message to You", icon: "chat" }, { kind: "question", label: "A Question for You", icon: "question" },
  { kind: "request", label: "Waiting on Your OK", icon: "hand" }, { kind: "trouble", label: "Something Went Wrong", icon: "warning" },
];
const BUZZ_WORDS = [{ value: "buzz", label: "Buzz" }, { value: "quiet", label: "Quiet" }];

type Prefs = { overdue: boolean; events: boolean; goals: boolean; checkins: boolean; emailAlerts: boolean; emailPreviews: boolean;
  lockDetails?: boolean; quietHours?: boolean; quietFrom?: string; quietTo?: string; quietAllow?: AlertKind[] };

// QUIET HOURS AND THE LOCK SCREEN (fine:52, fine:54). Each kind of alert this phone schedules, by name, so what still rings is a list he
// marks. The kinds and the words are the ones above on this page.
const RINGS: { kind: AlertKind; label: string; icon: LineIcon }[] = [
  { kind: "reminder", label: "Reminders", icon: "bell" }, { kind: "event", label: "Events", icon: "calendar" }, { kind: "checkin", label: "Daily Check-Ins", icon: "morning" },
  { kind: "mail", label: "Email Digest", icon: "mail" }, { kind: "rest", label: "Rest Timer", icon: "timer" }, { kind: "connection", label: "Email Connection", icon: "link" },
  // The one ping the server sends that he can let through (10/10 item 21). A message, a question and a request wait for the morning.
  { kind: "trouble", label: "Assistant Trouble", icon: "warning" },
];
// Email Alerts on and Show Previews OFF by default (L5: phone notifications are private by default).
const DEFAULT: Prefs = { overdue: true, events: true, goals: true, checkins: true, emailAlerts: true, emailPreviews: false };

// THE EMAIL SWITCHES' WORDS (2026-10-12, V14). Connection alerts are sent only by Apple push to the iPhone app, so on the
// web the row says where they arrive rather than claiming this browser gets them; the in-app status shows either way.
export const EMAIL_ALERTS = "Email Alerts";
export const SHOW_PREVIEWS = "Show Previews";
export function emailAlertsMeta(native: boolean): string {
  return native ? "When a Mailbox Needs You for 15 Min" : "Arrive in the iPhone App";
}
export const PREVIEWS_META = "Account Name Only";
export function emailFoot(native: boolean): string {
  return native
    ? "Alerts say only that HAiGEN needs your attention, and Show Previews adds the account's name, never a sender, subject or message"
    : "Email connection alerts arrive in the iPhone app and show inside HAiGEN, never in this browser";
}
export const EMAIL_WRITE_FAILED = "Couldn't Save Email Alerts · Your Last Setting Stands";

export default function NotificationsPage({ onBack, back = "Settings" }: { onBack: () => void; back?: string }) {
  const svc = useProfile();
  const tasks = useTasks();
  const categories = useCategories();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT);
  // THE REST SWITCH HAS ONE HOME (2026-10-05). It used to read and write
  // profile.notify.rest, which nothing but this page read, while the rest buzz
  // is gated by health settings restNotify (GymFlow). Health Settings changes
  // only the latter, so the two switches for the one alert could disagree. It
  // now shows and flips restNotify itself, re-read on mount and whenever the
  // app returns to the foreground, and the profile no longer carries a copy: a
  // stored `rest` is dropped on read so the next save clears it.
  const [restNotify, setRestNotify] = useState(() => readHealthSettings().restNotify);
  useEffect(() => {
    const reread = () => setRestNotify(readHealthSettings().restNotify);
    reread();
    const onVisible = () => { if (document.visibilityState === "visible") reread(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  useEffect(() => {
    void svc.get().then((p) => {
      const { rest: _legacyRest, ...stored } = (p?.notify ?? {}) as Record<string, unknown>;
      void _legacyRest;
      setPrefs({ ...DEFAULT, ...stored });
    });
  }, [svc]);
  // SHARED-F-02 (2026-09-05): the seam has always reported denial truthfully
  // and this page threw the answer away (`void requestNotificationPermission()`),
  // then printed "Check-ins and event reminders arrive on this phone" whatever
  // iOS had decided. With notifications denied in Settings, all four switches
  // turned on, saved, and promised alerts that every scheduler in the seam
  // silently declines to schedule. The page asks the OS what is true, on open
  // and again after each ask, and says that instead.
  const [perm, setPerm] = useState<NotifyPermission>("unsupported");
  const readPerm = useCallback(() => { void notificationPermissionState().then(setPerm); }, []);
  useEffect(() => { readPerm(); }, [readPerm]);
  // S1-03: this page is the honest place to ask for the OS permission its
  // own copy promises, the first time ANY switch goes on, not just Daily
  // check-ins. Turning off checkins while leaving events on used to leave
  // nothing that ever asked, so the event ladder was permanently blocked.
  // SHELL-F-14 (2026-09-05): the switch flipped, the write failed, nothing
  // said so, and the old setting was back on the next launch. Guarded, and
  // the switch goes back to what is actually stored.
  const native = Capacitor.isNativePlatform();
  const [emailLine, setEmailLine] = useState<string | null>(null);
  const set = async (patch: Partial<Prefs>) => {
    const prev = prefs;
    const next = { ...prefs, ...patch };
    setPrefs(next);
    setEmailLine(null);
    const ok = await attemptWrite(() => svc.save({ notify: next }));
    // A write that did not land puts the switch back and, for the email pair, says so on the page (a soft failure).
    if (!ok) { setPrefs(prev); if ("emailAlerts" in patch || "emailPreviews" in patch) setEmailLine(EMAIL_WRITE_FAILED); return; }
    // The rules reach what is already waiting on the phone, and the reminders are rebuilt whole under them.
    if ("lockDetails" in patch || Object.keys(patch).some((k) => k.startsWith("quiet"))) {
      rememberAlertRules(next);
      // And the server's own ping reads the same hours (0096). What it answered is kept, so the page can say when it is not holding them.
      void syncQuietRule(supabase as unknown as RpcClient | null, rulesOf(next)).then(setQuietSync);
      if (native) void applyAlertRules().then(() => armTaskReminders({ tasks, profile: svc, categories }, todayISO()));
    }
    if (Object.values(patch).some((on) => on === true)) await requestNotificationPermission();
    // SHARED-F-02: whatever the ask returned, re-read the OS state so the
    // foot and the locks below tell the truth about the answer just given.
    readPerm();
  };
  const denied = perm === "denied";
  // 2026-10-04: the permission was read on open and after each ask here, so a
  // person who went to iOS Settings, allowed notifications and came back to
  // this still-mounted page found the switches locked and the foot saying
  // "off" until they left and reopened it. The app coming back to the
  // foreground is the same signal the shell re-arms reminders on.
  useEffect(() => {
    if (!native) return;
    const onVisible = () => { if (document.visibilityState === "visible") readPerm(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [native, readPerm]);
  // A locked switch answers a tap with the reason (kit.tsx Switch: a locked
  // switch with no onLocked sat there dead, audit 2026-09-29).
  const sayDenied = () => showToast({ message: "Notifications Are Off for HAiGEN in iOS Settings · Turn Them on There" });
  // WEB PUSH (2026-09-20, Dave's go through Clemenza). The web half of this
  // page: one master switch behind a real tap, gated on a Home Screen launch
  // and iOS 16.4, with a sentence for every state, and a test row. It is all
  // or nothing: the server sends every alert to every device and the four
  // switches below only shape the in-app screen. The copy says so.
  const accessToken = useAccessToken();
  // One object per token. Made afresh on every drawing it re-ran the count below, whose answer drew the page again: with alerts on, this page
  // asked the server for the day's count without stopping for as long as it was open (found 25 December 2026).
  const deps = useMemo(() => ({ getToken: () => accessToken }), [accessToken]);
  const [web, setWeb] = useState<WebPushStatus | null>(null);
  const [quietSync, setQuietSync] = useState<QuietSync | null>(null);
  const [webBusy, setWebBusy] = useState(false);
  const [kinds, setKinds] = useState<PingKinds | null>(null);
  useEffect(() => {
    if (web !== "on") return;
    let on = true;
    void readPingKinds(supabase as unknown as RpcClient | null).then((k) => { if (on) setKinds(k); });
    return () => { on = false; };
  }, [web]);
  const pickKind = async (kind: PingKind, how: PingHow) => {
    if (!kinds || kinds[kind] === how) return;
    const prev = kinds;
    setKinds({ ...prev, [kind]: how });
    if (!(await setPingKind(supabase as unknown as RpcClient | null, kind, how))) {
      setKinds(prev);
      showToast({ error: true, message: "Not Saved · It Still Works the Way It Did" });
    }
  };
  const readWeb = useCallback(() => { if (!native) void currentStatus({ getToken: () => accessToken }).then(setWeb); }, [native, accessToken]);
  useEffect(() => { readWeb(); }, [readWeb]);
  useEffect(() => {
    if (native || !accessToken) return;
    void resubscribeIfNeeded({ getToken: () => accessToken }).then((r) => { if (r === "resubscribed" || r === "failed") readWeb(); });
  }, [native, accessToken, readWeb]);
  const toggleWeb = () => {
    if (webBusy || !web) return;
    setWebBusy(true);
    // enableWebPush calls Notification.requestPermission before its first
    // await, so this synchronous call from the tap is what keeps the dialog
    // legal on iOS. Nothing may be awaited before it.
    const p: Promise<string> = web === "on" ? disableWebPush(deps).then((ok) => (ok ? "off" : "failed")) : enableWebPush(deps);
    void p.then((r) => {
      setWebBusy(false);
      if (r === "denied") showToast({ message: "Notifications Are Blocked for HAiGEN · Allow Them in Your Phone or Browser Settings" });
      else if (r === "dismissed") showToast({ message: "Not Allowed Yet · Turn It on Whenever You Are Ready" });
      else if (r === "no-key") showToast({ message: "Alerts Aren't Ready on This Phone Yet" });
      else if (r === "failed") showToast({ error: true, message: "Could Not Change Alerts on This Phone · Try Again" });
      else if (r === "unauthenticated") showToast({ message: "Sign in Again to Set Up Alerts" });
      readWeb();
    });
  };
  const [webTesting, setWebTesting] = useState(false);
  const [board, setBoard] = useState<PhoneBoard | null>(null);
  const readBoard = useCallback(() => { void phoneBoard(deps).then(setBoard, () => {}); }, [deps]);
  useEffect(() => { if (web === "on") readBoard(); }, [web, readBoard]);
  const sendWebTest = async () => {
    if (webTesting) return;
    setWebTesting(true);
    const r = await sendTestAlert(deps);
    if (r !== "sent") {
      setWebTesting(false);
      showToast({ error: true, message: r === "unauthenticated" ? "Sign in Again to Send a Test" : "The Server Could Not Send a Test Alert" });
      return;
    }
    // 24 December 2026 ("The ping system has to be flawless"): a test is proven by this phone's own receipt, with the time it took. Sent is
    // not arrived, so a test that never reports back says so and stays up.
    const a = await testArrival(deps);
    setWebTesting(false);
    showToast(arrivalToast(a));
    readBoard();
  };
  // THE REMINDERS REBUILD (push D): "morning" is one setting for the whole
  // app (every Tomorrow Morning shortcut means it), and a test send shows
  // what a reminder looks like on this phone.
  const [morning, setMorning] = useState(morningTime());
  const morningWord = (hhmm: string) => { const t = fmtTime(hhmm); return `${t.time} ${t.ap}`; };
  const [testing, setTesting] = useState(false);
  const sendTest = async () => {
    if (testing) return;
    setTesting(true);
    const r = await sendTestReminder();
    setTesting(false);
    showToast({ message: r === "sent" ? `Test Reminder in ${TEST_REMINDER_DELAY_S} Seconds · Lock the Phone to See It` : r === "denied" ? "Notifications Are Off for HAiGEN in iOS Settings" : "Test Reminders Need the Phone App" });
  };
  return (
    <div className="screen ruled">
      <LargeTitleNav title="When It Interrupts You" lead="What may buzz your pocket, and when it stays quiet." back={back} onBack={onBack} />
      {!native && (
        <>
          <Head label="This Phone" />
          <Card>
            {/* A locked switch says why, on the row and again on a tap (audit
                2026-09-29: it stayed off and nothing said so). */}
            <Switch icon="device" label="Alerts on This Phone" meta={web === null ? "Checking" : webMeta(web)} on={web === "on"} locked={web === null || webBusy || switchLocked(web)} onToggle={toggleWeb} ariaLabel="Alerts on This Phone"
              onLocked={() => { if (web !== null && switchLocked(web)) showToast({ message: reasonFor(web) }); }} />
            {web === "on" && <Row icon="send" label={webTesting ? "Sending" : "Send a Test Alert"} meta="Arrives in a Few Seconds" onClick={() => void sendWebTest()} disabled={webTesting} chev />}
            {web === "on" && boardLine(board) && <Row icon="clock" label="Alerts in the Last Day" value={boardLine(board)!.value} meta={boardLine(board)!.meta} />}
          </Card>
          {webNote(web) && <Foot>{webNote(web)}</Foot>}
        </>
      )}
      {/* WHAT BUZZES (Settings B, Dave 25 December 2026). Each kind the server sends is Buzz or Quiet. It is drawn only once the server says
          it is reading the choices (0099), so no choice here is ever one that does nothing. */}
      {web === "on" && kinds && <>
        <Head label="What Buzzes" />
        <Card>
          {BUZZES.map((b) => <Menu key={b.kind} icon={b.icon} label={b.label} value={kinds[b.kind]} options={BUZZ_WORDS} onPick={(v) => void pickKind(b.kind, v as PingHow)} />)}
        </Card>
        <Foot>Buzz or Quiet · Quiet Waits in Needs You</Foot>
      </>}
      {/* EVERY SWITCH HERE DOES SOMETHING (22 December 2026). Overdue Tasks and Goal Nudges shaped the Notifications screen that left with the
          remodel, so they turned nothing on or off and they are gone. Events, check-ins and the rest timer are alerts the phone app
          schedules; the web build has nothing for them to do, so it does not show them. Denied at the OS level they are locked, and a
          locked tap says why (2026-10-04). */}
      {native && <>
        <Head label="Tell Me About" />
        <Card>
          <Switch icon="calendar" label="Today's Events" meta="Lock-Screen Alert 15 Min Before" on={prefs.events} locked={denied} onLocked={sayDenied} onToggle={() => set({ events: !prefs.events })} />
          <Switch icon="morning" label="Daily Check-Ins" meta="Morning and Night Prompts" on={prefs.checkins} locked={denied} onLocked={sayDenied} onToggle={() => set({ checkins: !prefs.checkins })} />
          {/* UP-ATH-03 (2026-09-06): the rest timer's buzz between sets, which the athlete asked for by starting the timer. */}
          <Switch icon="timer" label="Rest Timer" meta="A Buzz When the Rest Is Over" on={restNotify} locked={denied} onLocked={sayDenied} onToggle={() => { const next = !restNotify; updateHealthSettings({ restNotify: next }); setRestNotify(next); if (next) void requestNotificationPermission().then(() => readPerm()); }} />
        </Card>
      </>}
      {/* Only the phone app schedules alerts this device can hold or reword; an alert the server sends to a browser is written by the server. */}
      {native && <>
        <Head label="On a Locked Screen" />
        <Card>
          <Switch icon="lock" label="Show Titles and Names" meta="Off Says Only What Kind It Is" on={prefs.lockDetails === true} onToggle={() => void set({ lockDetails: !prefs.lockDetails })} />
        </Card>
      </>}
      {/* QUIET HOURS ARE FOR ANY PHONE THAT GETS ALERTS (10/10 item 21). They were drawn only in the native app, and the phone he uses is
          the Home Screen app, whose pings the server sends: it could not be given quiet hours at all. Each kind is offered only where
          it can ring: the phone app schedules the first six itself, and trouble from his assistants is the server's ping. */}
      {(native || web === "on") && <>
        <Head label="Quiet Hours" />
        <Card>
          <Switch icon="quiet" label="Quiet Hours" on={prefs.quietHours === true} onToggle={() => void set({ quietHours: !prefs.quietHours })} />
          {prefs.quietHours && ([["quietFrom", "From", DEFAULT_QUIET_FROM], ["quietTo", "To", DEFAULT_QUIET_TO]] as const).map(([key, label, first]) => (
            <div key={key} className="row set-row" onClick={focusField}>
              <LineGlyph name="clock" />
              <div className="conn-name">{label}</div>
              <input className="set-field" type="time" aria-label={"Quiet " + label} value={prefs[key] ?? first} onChange={(e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) void set({ [key]: e.target.value }); }} />
            </div>
          ))}
        </Card>
        {prefs.quietHours && <>
          <Head label="Still Rings in Quiet Hours" />
          <Card>
            {RINGS.filter((r) => (r.kind === "trouble" ? web === "on" : native)).map((r) => {
              const allow = prefs.quietAllow ?? DEFAULT_ALLOW;
              const on = allow.includes(r.kind);
              return <Switch key={r.kind} icon={r.icon} label={r.label} ariaLabel={r.label + " in Quiet Hours"} on={on} onToggle={() => void set({ quietAllow: on ? allow.filter((k) => k !== r.kind) : [...allow, r.kind] })} />;
            })}
          </Card>
          <Foot>An alert that quiet hours hold does not ring later, and it is still inside HAiGEN</Foot>
          {web === "on" && (quietSync === "not_live" || quietSync === "unknown") && <Foot>{QUIET_NOT_REACHED}</Foot>}
        </>}
      </>}
      {/* EMAIL (2026-10-12, Email v1 spec 10, L5): the server reads both switches at dispatch. Off by default for previews. */}
      <Head label="Email" />
      <Card>
        <Switch icon="mail" label={EMAIL_ALERTS} meta={emailAlertsMeta(native)} on={prefs.emailAlerts} onToggle={() => void set({ emailAlerts: !prefs.emailAlerts })} />
        <Switch icon="eye" label={SHOW_PREVIEWS} meta={PREVIEWS_META} on={prefs.emailPreviews} locked={!prefs.emailAlerts}
          onLocked={() => showToast({ message: "Turn on Email Alerts First" })} onToggle={() => void set({ emailPreviews: !prefs.emailPreviews })} />
      </Card>
      {emailLine ? <div className="pad-x"><div className="input-error" role="alert">{emailLine}</div></div> : <Foot>{emailFoot(native)}</Foot>}
      {/* A4 (audit 2026-08-21, catalog Q8: never promise what the platform
          cannot do). A page called Notifications with switches on it
          reads as phone alerts. On the web these switches only decide what
          appears on the Notifications screen inside the app, because the
          notification seam is a deliberate no-op off native: a PWA that asks
          for permission it will not use well has spent that permission for
          nothing. Say so once, plainly, instead of letting him find out by
          waiting for a buzz that was never coming. (2026-10-04: the two
          switches that were only ever lock-screen alerts, Daily check-ins and
          Rest timer, are not drawn on the web at all, so the foot's claim
          holds for every switch the web shows.) */}
      <Head label="Reminders" />
      <Card>
        {/* THE TITLE SAYS WHAT IT IS, AND THE ROW HAS NO SECOND LINE (2026-10-05, the round 2 review: "Morning" over "For Tomorrow Morning" said the same
            two words twice). The name is the whole of it. */}
        <Menu icon="morning" label="Tomorrow Morning" value={morning} word={morningWord(morning)} ariaLabel="Morning time"
          options={["06:00", "06:30", "07:00", "07:30", "08:00", "08:30", "09:00", "09:30", "10:00"].map((v) => ({ value: v, label: morningWord(v) }))}
          onPick={(v) => { setMorning(v); setMorningTime(v); }} />
        {native && <Row icon="send" label={testing ? "Sending" : "Send a Test Reminder"} meta={denied ? "Off in iOS Settings" : `Arrives in ${TEST_REMINDER_DELAY_S} Seconds`} onClick={() => void sendTest()} disabled={denied || testing} chev />}
      </Card>
      {/* On the web the note under the Alerts row (webNote) already says everything, so there is no second foot here. */}
      {native && (
        <Foot>
          {denied
            ? "Notifications are off for HAiGEN in iOS Settings, so check-ins, the rest timer and event alerts wait until you turn them on there"
            : perm === "prompt"
              // Asked for the first time by turning a switch on, which is what
              // S1-03 moved here. Saying so beats promising alerts that are
              // one unanswered dialog away from never coming.
              ? "Turn one on and iOS will ask to allow notifications."
              : "Check-ins and event reminders arrive on this phone."}
        </Foot>
      )}
      <div className="screen-foot" />
    </div>
  );
}
