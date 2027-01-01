import { useCallback, useEffect, useState } from "react";
import { clock12 } from "../shared/clock";
import { CoreLine, CoreSection, PageHero } from "../core/CorePage";
import { lineMark } from "../shared/lineIcons";
import SkeletonScreen from "../shared/SkeletonScreen";

// GIVING THE HOUR BACK (Track 3, 2026-09-19). The second screen with no session
// behind it, reached only from the link in a visitor's own confirmation email.
//
// WHY IT EXISTS. The receipt used to say "reply to this email" and nothing
// more, which puts the work on the host and leaves the visitor with no idea
// whether anything happened. That is how a cancellation becomes a no-show: the
// person decides they cannot make it, sends a message into a mailbox, hears
// nothing, and the hour stays blocked on somebody's calendar for a meeting
// neither of them is going to.
//
// THREE THINGS IT GETS RIGHT.
//
//   IT SHOWS THE MEETING BEFORE IT OFFERS THE BUTTON. Nobody should cancel
//   something they cannot see. The times are drawn on the visitor's own clock,
//   the same rule the booking grid follows.
//
//   AN ALREADY-CANCELLED BOOKING IS A SUCCESS, NOT AN ERROR. Somebody who taps
//   the link in an old email is told the meeting is off, which it is. "No such
//   booking" would read as the link being broken and send them to write an
//   email after all.
//
//   IT SAYS WHAT IT DID, NOT THAT IT WORKED. The last screen states the hour is
//   free and the host will see it, because "Done" tells a person nothing about
//   whether they still need to do something.

export interface CancelFace { name: string; status: string; startMs: number | null; endMs: number | null }

type Phase =
  | { k: "loading" }
  | { k: "gone" }
  | { k: "standing"; booking: CancelFace }
  | { k: "off"; booking: CancelFace; justNow: boolean };

const dayLabel = (ms: number): string =>
  new Date(ms).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
const timeLabel = (ms: number): string =>
  clock12(ms);

/** The meeting in one line, on the visitor's clock, or null when the times did
 *  not survive the trip. A screen with no time on it is still honest; a screen
 *  with the wrong time is not. */
export function whenLine(b: CancelFace): string | null {
  if (b.startMs === null) return null;
  const day = dayLabel(b.startMs);
  return b.endMs === null
    ? `${day} at ${timeLabel(b.startMs)}`
    : `${day}, ${timeLabel(b.startMs)} to ${timeLabel(b.endMs)}`;
}

export default function PublicCancelPage({ bookingId, fetchImpl = fetch }: { bookingId: string; fetchImpl?: typeof fetch }) {
  const [phase, setPhase] = useState<Phase>({ k: "loading" });
  const [busy, setBusy] = useState(false);
  const [slots, setSlots] = useState<{ startMs: number; endMs: number }[] | null>(null);
  const [choice, choose] = useState<number>();
  const [receipt, showReceipt] = useState<string>();
  const [moved, setMoved] = useState(false);
  const tell = (sent?: boolean) => showReceipt(sent === undefined ? undefined : sent ? "Email receipt sent" : "Email receipt unavailable");
  const headers = (booking: CancelFace) => ({
    "content-type": "application/json", "X-Guest-Timezone": localZone(),
    ...(booking.startMs === null ? {} : { "If-Match": '"' + booking.startMs + '"' }),
  });
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetchImpl(`/api/book?cancel=${encodeURIComponent(bookingId)}`);
      if (!r.ok) { setPhase({ k: "gone" }); return; }
      const body = (await r.json()) as { booking?: CancelFace };
      const b = body.booking;
      if (!b) { setPhase({ k: "gone" }); return; }
      setPhase(b.status === "confirmed" ? { k: "standing", booking: b } : { k: "off", booking: b, justNow: false });
    } catch {
      setPhase({ k: "gone" });
    }
  }, [bookingId, fetchImpl]);
  useEffect(() => { void load(); }, [load]);

  const reschedule = async (startMs?: number) => {
    if (phase.k !== "standing" || busy) return;
    setBusy(true);
    setErr(null);
    showReceipt(undefined);
    try {
      if (startMs === undefined) {
        const r = await fetchImpl(`/api/book?cancel=${encodeURIComponent(bookingId)}&times=1`);
        if (!r.ok) throw new Error();
        const body = await r.json();
        if (!Array.isArray(body.slots)) throw new Error();
        setSlots(body.slots);
        choose(undefined);
        return;
      }
      const r = await fetchImpl("/api/book", { method: "PATCH", headers: headers(phase.booking),
        body: JSON.stringify({ cancel: bookingId, startMs }) });
      if (r.status === 409) {
        setSlots(null);
        await load();
        setErr("Booking changed · Check the times again");
        return;
      }
      const answer = await r.json();
      if (!r.ok || !answer.moved || answer.startMs !== startMs || !Number.isFinite(answer.endMs)) throw new Error();
      setPhase({ k: "standing", booking: { ...phase.booking, startMs, endMs: answer.endMs } });
      setSlots(null);
      setMoved(true);
      tell(answer.told);
    } catch { setErr("Could not verify the time · Check this booking again"); }
    finally { setBusy(false); }
  };

  const cancel = async () => {
    if (phase.k !== "standing" || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await fetchImpl("/api/book", {
        method: "DELETE",
        headers: headers(phase.booking),
        body: JSON.stringify({ cancel: bookingId }),
      });
      if (!r.ok) { setErr("Could not cancel that booking."); return; }
      const body = (await r.json()) as { already?: boolean; told?: boolean };
      tell(body.told);
      setPhase({ k: "off", booking: phase.booking, justNow: body.already !== true });
    } catch {
      setErr("Could not reach the booking service.");
    } finally {
      setBusy(false);
    }
  };

  // THE SIGNED LOOK, FOR A VISITOR TOO (D3 A, D4 A, D5 B; moved 29 December 2026, it was debt in core/exceptions.ts). Every state opens
  // with its name large and one true sentence, and the meeting is a plain line with its small icon under its own name, on the page and
  // not in a box. The head sits in the same boxes the wait holds (shared/SkeletonScreen), so the name lands where its place was kept.
  if (phase.k === "loading") return <SkeletonScreen />;

  if (phase.k === "gone") {
    return (
      <div className="screen ruled bk-page">
        <div className="pagehead"><PageHero title="We Could Not Find That Booking" lead="The link may be mistyped, and replying to your confirmation email reaches a person." /></div>
        <div className="screen-foot" />
      </div>
    );
  }

  const b = phase.booking;
  const when = whenLine(b);

  if (phase.k === "off") {
    return (
      <div className="screen ruled bk-page">
        {/* One quiet line, never two (§AK, 2026-09-26): both outcomes say
            what happened and that nothing is left for the visitor, in one
            sentence each. It is the page's one sentence. */}
        <div className="pagehead">
          <PageHero title={phase.justNow ? "Cancelled" : "Already Cancelled"} lead={phase.justNow
            ? "The hour is free again and has come off their calendar, so nothing else is needed from you."
            : "This meeting was already off, so there is nothing left to do."} />
        </div>
        <Meeting name={b.name} when={when} />
        {receipt && <p role="status">{receipt}</p>}
        <div className="screen-foot" />
      </div>
    );
  }

  return (
    <div className="screen ruled bk-page">
      <div className="pagehead"><PageHero title={moved ? "Booking Rescheduled" : "Cancel This Booking"} lead={moved ? "Your new time is confirmed." : "The hour goes back on offer and the meeting comes off their calendar."} /></div>
      <Meeting name={b.name} when={when} zone={localZone()} />
      <div className="core-sect bk-form">
        {err && <div className="input-error">{err}</div>}
        {receipt && <p role="status">{receipt}</p>}
        <p className="input-hint">Cancellation releases this time immediately, while rescheduling holds it until the new time is confirmed.</p>
        {slots ? <>
          {slots.length ? <label>Available Times
            <select className="input" value={choice ?? ""} disabled={busy} onChange={e => choose(Number(e.target.value) || undefined)}>
              <option value="">Choose a New Time</option>
              {slots.map(s => <option key={s.startMs} value={s.startMs}>{whenLine({ ...b, ...s })}</option>)}
            </select>
          </label> : <p role="status">No other times available</p>}
          {!!slots.length && <button type="button" className="btn btn-primary btn-block" disabled={!choice || busy}
            onClick={() => void reschedule(choice)}>{busy ? "Saving…" : "Confirm New Time"}</button>}
          <button type="button" className="btn btn-secondary btn-block" disabled={busy} onClick={() => setSlots(null)}>Keep Current Time</button>
        </> : <>
        <button type="button" className="btn btn-secondary btn-block" disabled={busy} onClick={() => void reschedule()}>Reschedule</button>
        <button type="button" className="btn btn-primary btn-block" onClick={() => void cancel()} disabled={busy}>
          {busy ? "Working…" : "Cancel It"}
        </button>
        </>}
      </div>
      <div className="screen-foot" />
    </div>
  );
}

/** The meeting, shown before any button: its name in large plain words, then its time on the visitor's clock as one line. Whose clock
 *  that is rides the line as its one grey while the meeting still stands. A time that did not survive the trip draws no line. */
function Meeting({ name, when, zone }: { name: string; when: string | null; zone?: string }) {
  return (
    <CoreSection title={name}>
      {when && <CoreLine mark={lineMark("calendar")} title={when} facts={[zone]} />}
    </CoreSection>
  );
}

const localZone = (): string => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; }
};
