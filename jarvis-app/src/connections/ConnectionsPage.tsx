import type { LineIcon } from "../shared/lineIcons";
import { AlsoHere } from "../settings/kit";
import { useEffect, useRef, useState } from "react";
import { useSchedule, useProfile } from "../data/NotesProvider";
import { useOptionalSession } from "../auth/AuthProvider";
import { useConnectionStatus } from "./useConnectionStatus";
import { useGoogle } from "./google/GoogleSession";
import { ReconnectCancelled } from "./google/reconnect";
import { googleConfigured } from "./google/config";
import { importCalendar } from "./google/sync";
import { Mail, CalendarDays, Link2, RotateCcw } from "../shared/icons";
import { FormSheet, Group, SwitchRow, Row as SheetRow, DeleteRow } from "../shared/FormSheet";
import ChangeSheet, { type ChangeLine } from "../shared/ChangeSheet";
import RowCtxAction from "../shared/RowCtxAction";
import { WRITE_FAILED_MESSAGE } from "../shared/guard";
import { pressable } from "../shared/pressable";
import { useLeaveVia } from "../shell/navOrigin";
import { flagOn } from "../substrate/flags";
import PageHeader from "../shared/PageHeader";

/** What this account does here that stops when it goes: only what its own switches have on. */
export function lossLines(a: { mail: boolean; cal: boolean }): ChangeLine[] {
  return [
    ...(a.mail ? [
      { key: "read", icon: "mail" as const, label: "Reading Its Mail", meta: "New Messages Stop Arriving Here" },
      { key: "send", icon: "send" as const, label: "Sending From It", meta: "Replies, Archive, and Trash Stop Too" },
    ] : []),
    ...(a.cal ? [{ key: "cal", icon: "calendar" as const, label: "Calendar Import", meta: "New Google Events Stop Coming In" }] : []),
    { key: "sign", icon: "key", label: "Its Saved Sign-In", meta: "Removed Here and Turned Off at Google" },
  ];
}

// Settings -> Connections (multi-account, 2026-08-04). Each Google account is
// its own row with its own feature toggles and its own disconnect. Adding an
// account opens Google's chooser; reconnecting a known one uses a login hint
// so the chooser stays out of the way. Honest "setup required" until a client
// id exists.
// 2026-10-05 (the catalog gate, Dave "I am sick of this"). This line had a
// middle dot typed into it and rendered in the row's meta line (§AM F3: the
// separator is the stylesheet's, never a character in a string), it was
// sentence case, and its first half ("Tap Reconnect to sign in again") said
// what the Reconnect chip beside it, and the row's own tap, already are. What
// is left is the one thing the row does not say: what Google will ask for.
export const SIGN_IN_SOON = "Google Sign-In Opens Soon";
export const SIGNED_OUT_HELP = "Google Asks Once for Access to Gmail, Calendar and Drive";

export default function ConnectionsPage({
  onBack,
  configured = googleConfigured(),
  also,
}: {
  onBack?: () => void;
  configured?: boolean;
  /** Remodel stage 7: the settings that live inside Connections now (Email Signatures, Booking). */
  also?: { label: string; icon: LineIcon; onOpen: () => void }[];
}) {
  const g = useGoogle();
  // THE PROVEN STATUS (Foundation Fix Spec 1): what each account's connection is, from a real refresh and a named read, not from a stored token.
  const authSession = useOptionalSession();
  const proven = useConnectionStatus(authSession?.access_token, authSession?.user.id);
  const schedule = useSchedule();
  const profile = useProfile();
  // Open tracking made visible (2026-08-09): the pixel rode on every send
  // with no disclosure and no way off. Default stays on (that is what the
  // app always did); the switch and the privacy-policy line are the fix.
  const [trackOpens, setTrackOpens] = useState(true);
  useEffect(() => {
    let on = true;
    profile.get().then((p) => { if (on) setTrackOpens(p?.trackOpens !== false); });
    return () => { on = false; };
  }, [profile]);
  const [busy, setBusy] = useState(false);
  // WHAT STOPS, BEFORE IT STOPS (M093 "Connection > Preview loss of access > Revoke"; fine:60; Dave, 22 December 2026: where a pick and
  // the current app disagree, the pick wins). It replaces the armed second tap: the sheet names what this account does here, and Disconnect is its button.
  const [losing, setLosing] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // THE ACCOUNT'S SHEET (Dave 2026-10-05, locked: tap a row, its sheet holds every action; no chip or pill on a row).
  // Email and Calendar are switches (state, not commands), Reconnect and Disconnect are its action rows.
  const [sheetEmail, setSheetEmail] = useState<string | null>(null);
  // A sign-in in flight (2026-10-10). One at a time; Cancel releases the page at once, and an answer that arrives after a cancel
  // still keeps the sign-in (the session stores it) but no longer moves this page.
  const authOp = useRef(0);
  const [authBusy, setAuthBusy] = useState(false);

  // READY BEFORE THE TAP (2026-10-10, the Sign In Again that did nothing): Google's window may only open inside the tap, so the
  // work that used to run first (a token refresh, the server's reconnect attempt, loading Google's script) runs now instead.
  const { warmAdd, warmReconnect } = g;
  const signedOutKey = g.accounts.filter((a) => !g.tokenEmails.includes(a.email)).map((a) => a.email).join(",");
  useEffect(() => { if (configured) warmAdd(); }, [configured, warmAdd]);
  useEffect(() => {
    if (!configured) return;
    for (const email of signedOutKey ? signedOutKey.split(",") : []) warmReconnect(email);
  }, [configured, signedOutKey, warmReconnect]);
  useEffect(() => {
    if (!configured || !sheetEmail) return;
    // The sheet's button: Reconnect for a signed-out account (silent first), Sign In Again otherwise (straight to consent).
    warmReconnect(sheetEmail, { consent: g.tokenEmails.includes(sheetEmail) });
  }, [configured, sheetEmail, warmReconnect, g.tokenEmails]);

  const run = async (work: () => Promise<string | null>) => {
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      setStatus(await work());
    } catch (e) {
      setError((e as Error).message || "Something Went Wrong");
    } finally {
      setBusy(false);
    }
  };

  // PLUMB-F-16 (2026-09-05): the chips and the tracking switch were the only
  // controls on this page that did not go through run(). They fired the write
  // and forgot it, so a save that failed offline or on a token blip left the
  // new state on screen, said nothing, and was gone on the next open. For the
  // tracking switch that meant a pixel he believed he had turned off still
  // riding on every send. Both go through run() now, and both put the control
  // back where it was when the write does not land. The page already has its
  // own error line, so the failure rides that instead of a toast, wearing the
  // app's one standard sentence for a write that did not land.
  const toggleFeature = (email: string, key: "mail" | "cal", on: boolean) => run(async () => {
    // GoogleSession.persist reverts its own optimistic update on failure, so
    // the chip follows the account list back.
    try {
      await g.setFeature(email, key, on);
    } catch {
      throw new Error(WRITE_FAILED_MESSAGE);
    }
    // No receipt on success: the chip's own state is the receipt.
    return null;
  });

  const toggleTrackOpens = () => run(async () => {
    const next = !trackOpens;
    setTrackOpens(next);
    try {
      await profile.save({ trackOpens: next });
    } catch {
      setTrackOpens(!next);
      throw new Error(WRITE_FAILED_MESSAGE);
    }
    return null;
  });

  // PLUMB-F-07 (2026-09-05): the import changes and removes events now, not
  // only adds them, so the receipt says all three. Silent on anything that
  // was zero, so a plain first connect still reads "Imported 12 events."
  const importLine = (s: { created: number; updated: number; removed: number }) => {
    const parts: string[] = [];
    if (s.created > 0) parts.push("Imported " + s.created + (s.created === 1 ? " Event" : " Events"));
    if (s.updated > 0) parts.push("Updated " + s.updated + (s.updated === 1 ? " Event" : " Events"));
    if (s.removed > 0) parts.push("Removed " + s.removed + (s.removed === 1 ? " Cancelled Event" : " Cancelled Events"));
    // Fragments joined by a dot, Title Case, no full stops: the receipt used
    // to read "Imported 12 events. Updated 2 events." (2026-10-05).
    return parts.length > 0 ? " \u00b7 " + parts.join(" \u00b7 ") : "";
  };

  // A sign-in: Google's window opens inside the call (the session prepared it), so this must run straight from the tap with
  // nothing awaited before work(). It never sticks: Cancel releases it, and the session's own backstop ends a window that
  // never answers.
  const runAuth = (work: () => Promise<string | null>) => {
    const op = ++authOp.current;
    setError(null);
    setStatus(null);
    setBusy(true);
    setAuthBusy(true);
    const pending = work();
    void pending.then(
      (line) => { if (authOp.current === op) setStatus(line); },
      (e: unknown) => {
        if (authOp.current !== op) return;
        // A window the person closed is their choice, not an error.
        if (e instanceof ReconnectCancelled) return;
        setError((e as Error).message || "Something Went Wrong");
      },
    ).finally(() => {
      if (authOp.current !== op) return;
      setBusy(false);
      setAuthBusy(false);
    });
  };

  const cancelAuth = () => {
    authOp.current++;
    setBusy(false);
    setAuthBusy(false);
    setError(null);
    setStatus(null);
  };

  const addAccount = () => runAuth(async () => {
    const { api, email } = await g.addAccount();
    return email + " Connected" + importLine(await importCalendar(api, schedule));
  });

  // Reconnect one account. A signed-out account tries the stored sign-in first (no window when it still works); Sign In Again
  // on a signed-in account goes straight to Google's consent screen, which is what the person asked for (2026-10-10).
  const reconnectOne = (email: string, signedOut: boolean) => runAuth(async () => {
    await g.reconnect(email, { consent: !signedOut });
    return email + (signedOut ? " Reconnected" : " Connected");
  });

  const reconnectAll = () => run(async () => {
    await g.connect();
    for (const { api } of g.apis("cal")) await importCalendar(api, schedule).catch(() => {});
    return "Connected";
  });

  const leave = useLeaveVia("Settings", () => onBack?.());
  // The pixel is added by the legacy mail pump alone. The unified Email tab
  // (email_intake_v1) has no tracking code on its send path, so there the
  // switch would say on or off over a send that does neither (2026-10-04); it
  // is not shown rather than shown dead.
  const showTracking = g.accounts.some((a) => a.mail) && !flagOn("email_intake_v1");

  return (
    <div className="screen ruled">
      {/* BACK IS WHERE YOU CAME FROM (Dave 2026-09-21). This said "Settings"
          and it is mounted by the Settings flow, so the label was true about
          its parent and false about the journey: Email's own Connections row
          jumps straight here, and the only button on the page then took him
          to a screen he had not opened. */}
      {/* THE SAME HEADER AS EVERY OTHER SETTINGS PAGE (2026-10-05, Dave "everything should look perfect": this page drew its own
          nav-bar and nav-large, a taller bar in a different shade with no title rule). The back label stays where he came from. */}
      <PageHeader title="Where Your Information Comes From" lead="Your connections: the accounts HAiGEN can read from." back={leave.label} onBack={leave.onBack} />

      {/* THE ACCOUNTS HEAD HOLDS THE SECTION'S ACTIONS (Dave 2026-10-05, locked: a section-level action lives in the
          head, never at the foot of a list): Add Account, and Reconnect All once every account has signed out. With no
          account yet the screen's one filled primary (Connect Google) is the way in, and stays. */}
      <div className="sh2 sh2-quiet"><span className="t">Google Accounts</span>{g.accounts.length > 0 && <span className="n">{g.accounts.length}</span>}
        {g.accounts.length > 0 && (
          <span className="sec-left">
            {!g.hasToken && <button className="see-all pill-action" disabled={busy} onClick={reconnectAll}>Reconnect All</button>}
            <button className="see-all pill-action" disabled={!configured || busy} onClick={addAccount}>{busy ? "Connecting" : "Add Account"}</button>
            {authBusy && <button className="see-all pill-action" onClick={cancelAuth}>Cancel</button>}
          </span>
        )}
        {/* THE ONE CAPSULE OF AN EMPTY SCREEN IS THE HEAD'S (D9, the round 2 review): with no account yet, Connect Google is the way in, drawn in the head
            like every other empty screen's capsule and not as a filled block under the words. With no Google client there is nothing to tap, so no capsule. */}
        {/* ... AND IT IS THERE BEFORE SIGN-IN OPENS TOO (the ship-blocker review, 2026-10-05: "a dead-end empty state with no action"). The
            capsule is drawn whether or not this build has a Google client; with none, its tap answers in one warm line instead of opening a
            sign-in that cannot work, so the screen always shows its one verb and never a blank. */}
        {g.accounts.length === 0 && authBusy && <button className="see-all pill-action" onClick={cancelAuth}>Cancel</button>}
        {g.accounts.length === 0 && (
          <button className="see-all pill-action" disabled={busy}
            onClick={configured ? addAccount : () => { setError(null); setStatus(SIGN_IN_SOON); }}>
            {busy ? "Connecting" : "Connect Google"}
          </button>
        )}
      </div>
      {/* THE ONE EMPTY STATE (D9, the round 2 review: Connections drew its empty state inside a card while Email Sections and What JARVIS Learned drew
          theirs bare, at three different heights). A screen that is empty says so with the app's one primitive: the glyph in its type's colour, a Title Case
          title, ONE warm line, bare under the head it belongs to. No card, and no engineering vocabulary: with no Google client in this build there is
          nothing to tap, so it says plainly that sign-in is on its way, and the capsule appears in the head the moment there is something to do. */}
      {g.accounts.length === 0 ? (
        !configured ? (
          <div className="empty-state empty-compact">
            <div className="empty-icon cat-fg-blue"><Link2 className="ic" /></div>
            <div className="empty-title">Google Is Not Connected Yet</div>
            <div className="empty-sub">Mail and Calendar Join Once Sign-In Opens</div>
          </div>
        ) : (
          <div className="empty-state empty-compact">
            <div className="empty-icon cat-fg-teal"><Mail className="ic" /></div>
            <div className="empty-title">No Accounts Yet</div>
            <div className="empty-sub">Connect Google to Bring in Mail and Calendar</div>
          </div>
        )
      ) : (
        <div className="pad-x"><div className="card list-card-ruled">
          {g.accounts.map((a) => {
            const signedOut = !g.tokenEmails.includes(a.email);
            return (
            // The whole row is the door (Dave 2026-09-15, "I want all rows clickable"): it opens the account's sheet.
            <div className="row" key={a.email} {...pressable(() => setSheetEmail(a.email))}>
              {/* Mail is teal in the key (§AQ: Person / Mail); sky is Event (2026-10-05). */}
              <div className="proj-icon cat-bg-teal"><Mail className="ic" /></div>
              <div className="row-grow">
                <div className="conn-name truncate">{a.email}</div>
                {/* Per-account signed-out state (2026-08-09): one expired
                    account used to silently drop its mail from the unified
                    inbox with no reconnect anywhere; Reconnect All only
                    appeared when EVERY account was out. */}
                {(() => {
                  const v = proven.views.get(a.email.toLowerCase());
                  return v ? <div className="facts"><span className={"fact " + (v.state === "connected" ? "good" : "warn")}>{v.headline}</span></div> : null;
                })()}
                {signedOut && <div className="facts"><span className="fact warn">Signed Out</span></div>}
                {/* Audit 2026-09-29: "Signed out" alone left no next step.
                    Same scopes as ever; this only says what Reconnect does. */}
                {signedOut && <div className="conn-meta">{SIGNED_OUT_HELP}</div>}
                {/* A connection nothing has stored is shown as what it is
                    (2026-09-29): it works now and is gone at the next launch,
                    which is not what "Connected" has ever promised here. */}
                {!signedOut && !g.connectionOf(a.email).durable && <div className="facts"><span className="fact warn">Temporary</span></div>}
              </div>
              {/* ITS MOMENT HAS COME (Dave 2026-10-05): a signed-out account quietly shows its one verb, as text. */}
              <RowCtxAction when={signedOut && !busy} label="Reconnect" ariaLabel={"Reconnect " + a.email} onAct={() => reconnectOne(a.email, true)} />
            </div>
            );
          })}
        </div></div>
      )}

      {(g.accounts.some((a) => a.cal) || showTracking) && <div className="sh2 sh2-quiet"><span className="t">What Flows In</span></div>}
      {g.accounts.some((a) => a.cal) && (
        <div className="pad-x"><div className="card list-card-ruled"><div className="row">
          <div className="proj-icon cat-bg-sky"><CalendarDays className="ic" /></div>
          <div className="row-grow">
            <div className="conn-name">Calendar Import</div>
            {/* SAYS ONLY WHAT IT KNOWS (2026-10-10): this row read as "Connected" beside an account whose mail could not be read, and
                both were true. Calendar import runs on the phone's own Google sign-in; the mail check is the server's. So the row marks
                a source whose sign-in is gone as paused, and claims nothing about mail. */}
            <div className="conn-meta">Events Flow Into Schedule</div>
            {/* Only a paused source is named: with every sign-in live the row says no more than it did. No typed dot (the facts row draws them). */}
            {g.accounts.some((a) => a.cal && !g.tokenEmails.includes(a.email)) && (
              <div className="facts">
                {g.accounts.filter((a) => a.cal && !g.tokenEmails.includes(a.email)).map((a) => <span className="fact warn" key={a.email}>Paused for {a.email}</span>)}
              </div>
            )}
          </div>
        </div></div></div>
      )}

      {showTracking && (
        <div className="pad-x"><div className="card list-card-ruled conn-mail-card"><div className="row" {...pressable(() => { if (!busy) void toggleTrackOpens(); })}>
          <div className="row-grow">
            <div className="conn-name">Know When Your Email Is Opened</div>
            <div className="conn-meta">Read Receipts on Sent Mail, Which Power Opened</div>
          </div>
          <button
            className={"switch" + (trackOpens ? "" : " off")}
            role="switch"
            aria-checked={trackOpens}
            aria-label="Know When Your Email Is Opened"
            disabled={busy}
            onClick={(ev) => { ev.stopPropagation(); void toggleTrackOpens(); }}
          />
        </div></div></div>
      )}

      {(() => {
        const a = sheetEmail ? g.accounts.find((x) => x.email === sheetEmail) : undefined;
        if (!a) return null;
        const signedOut = !g.tokenEmails.includes(a.email);
        return (
          <FormSheet title="Google Account" onCancel={() => setSheetEmail(null)} onSave={() => setSheetEmail(null)} saveLabel="Done">
            <Group label={a.email}>
              <SwitchRow tone="teal" glyph={<Mail className="ic" />} label="Email" ariaLabel={"Email for " + a.email}
                on={a.mail} onToggle={() => { if (!busy) void toggleFeature(a.email, "mail", !a.mail); }} />
              <SwitchRow tone="sky" glyph={<CalendarDays className="ic" />} label="Calendar" ariaLabel={"Calendar for " + a.email}
                on={a.cal} onToggle={() => { if (!busy) void toggleFeature(a.email, "cal", !a.cal); }} />
              {/* NO DRIVE SWITCH (2026-10-04). It stored a flag that nothing
                  read: Grant Access still only opens Google's own request
                  page and no code calls Drive, so it was a switch wired to
                  nothing. The stored field stays readable in the profile for
                  the day a Drive call exists. */}
            </Group>
            <Group className="xs-actions">
              <SheetRow tone="blue" glyph={<RotateCcw className="ic" />} label={signedOut ? "Reconnect" : "Sign In Again"} chev
                onClick={() => {
                  // Never a silent no-op (2026-10-10): a sign-in left hanging is released and this one starts, inside the tap.
                  if (authBusy) cancelAuth(); else if (busy) return;
                  setSheetEmail(null);
                  reconnectOne(a.email, signedOut);
                }} />
            </Group>
            <Group className="xs-actions">
              <DeleteRow label="Disconnect" onClick={() => { if (busy) return; setSheetEmail(null); setLosing(a.email); }} />
            </Group>
          </FormSheet>
        );
      })()}
      {(() => {
        const a = losing ? g.accounts.find((x) => x.email === losing) : undefined;
        if (!a) return null;
        return <ChangeSheet title="Disconnect" about={a.email} verb="Disconnect" lines={lossLines(a)}
          note="Everything Already in HAiGEN Stays, and You Can Connect This Account Again"
          onCancel={() => setLosing(null)}
          onConfirm={() => { setLosing(null); void run(async () => { await g.disconnect(a.email); return a.email + " Disconnected"; }); }} />;
      })()}
      {status && <div className="pad-x conn-status">{status}</div>}
      {error && <div className="pad-x conn-error">{error}</div>}
      <AlsoHere rows={also} />
      <div className="screen-foot" />
    </div>
  );
}
