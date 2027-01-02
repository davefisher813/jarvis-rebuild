import { useCallback, useEffect, useState } from "react";
import { clock12 } from "../shared/clock";
import { CoreLine, CoreSection, PageHero } from "../core/CorePage";
import { lineMark } from "../shared/lineIcons";
import SkeletonScreen from "../shared/SkeletonScreen";
import SkeletonRows from "../shared/SkeletonRows";
import type { PolicyFace } from "./guestPolicy";
import { zoneSays } from "./zoneWords";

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
//   THE GUEST CAN MOVE IT THEMSELVES (fine:81, 29 December 2026). His pick: "Show policy then confirm and send receipt", with a move
//   added on this screen by the ruling of 17 December. The owner's policy is said in the page's one sentence BEFORE anything is tried;
//   the times are the server's own open times, the same arithmetic the booking page is given; the booking keeps standing exactly as it
//   was until the move is confirmed, and the move is one change on the server, so there is never a moment with two meetings or none.
//   A server that sends no policy (an older one) gets this page as it always was: the meeting and Cancel It.
//
//   IT SAYS WHAT IT DID, NOT THAT IT WORKED. The last screen states the hour is
//   free and the host will see it, because "Done" tells a person nothing about
//   whether they still need to do something.

export interface CancelFace { name: string; status: string; startMs: number | null; endMs: number | null }
interface Slot { startMs: number; endMs: number }

type Phase =
  | { k: "loading" }
  | { k: "gone" }
  | { k: "standing"; booking: CancelFace; policy: PolicyFace | null }
  | { k: "times"; booking: CancelFace; policy: PolicyFace; slots: Slot[] | null }
  | { k: "moved"; booking: CancelFace; was: CancelFace; told: boolean }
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

/** The open times in the visitor's own days: a time's date on the owner's calendar can be another day on the visitor's. */
function byLocalDay(slots: Slot[]): { key: string; label: string; slots: Slot[] }[] {
  const days = new Map<string, Slot[]>();
  for (const s of slots) {
    const d = new Date(s.startMs);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    days.set(key, [...(days.get(key) ?? []), s]);
  }
  return [...days.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([key, list]) => ({ key, label: dayLabel(list[0]!.startMs), slots: list }));
}

// WHAT THE GUEST IS TOLD. Sentences to somebody else, so they live on this page and not with the rule they say.
const hoursWord = (h: number): string => (h % 24 === 0 && h >= 48 ? `${h / 24} days` : `${h} ${h === 1 ? "hour" : "hours"}`);
const until = (h: number): string => (h > 0 ? `until ${hoursWord(h)} before it starts` : "any time before it starts");

/** THE POLICY, SAID TO THE GUEST BEFORE THEY TRY: one sentence, and where nothing can be done here it carries the way forward. */
export function guestSentence(f: PolicyFace): string {
  const reply = "reply to your confirmation email and it reaches a person";
  if (!f.canMove && !f.canCancel) {
    return f.cancelWhy === "TOO_LATE"
      ? `It is inside ${hoursWord(f.noticeHours)} of the start, which is too late to move or cancel here, so ${reply}.`
      : `This can no longer be changed here, so ${reply}.`;
  }
  if (!f.canMove) {
    const why = f.moveWhy === "STARTED" ? "It has already started, so it cannot be moved"
      : f.maxMoves === 0 ? "Moving is switched off for this meeting"
      : "It has already been moved as many times as it can be";
    return `${why}; you can still cancel it, or ${reply}.`;
  }
  const left = f.maxMoves === null ? null : f.maxMoves - f.moves;
  const moves = left === null ? "" : left === 1 ? " once more" : ` ${left} more times`;
  return `You can move this to another time${moves} or cancel it, ${until(f.noticeHours)}.`;
}

/** What a refused move or cancel says on the guest's page: what happened, and the way forward. */
export function refusalSentence(code: string): string {
  const reply = "reply to your confirmation email and it reaches a person";
  switch (code) {
    case "TAKEN": return "Someone just took that time, so pick another.";
    case "TOO_LATE": return `It is now too late to change this here, so ${reply}.`;
    case "NO_MOVES_LEFT": return `This booking cannot be moved again here, so ${reply}.`;
    case "STARTED": return `This meeting has already started, so ${reply}.`;
    case "NOT_STANDING": return "This booking was already cancelled, so there is nothing to move.";
    case "NOT_OPEN": return "That time is no longer open, so pick another.";
    default: return `That did not go through, so try again, or ${reply}.`;
  }
}

export default function PublicCancelPage({ bookingId, fetchImpl = fetch }: { bookingId: string; fetchImpl?: typeof fetch }) {
  const [phase, setPhase] = useState<Phase>({ k: "loading" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetchImpl(`/api/book?cancel=${encodeURIComponent(bookingId)}`);
      if (!r.ok) { setPhase({ k: "gone" }); return; }
      const body = (await r.json()) as { booking?: CancelFace; policy?: PolicyFace };
      const b = body.booking;
      if (!b) { setPhase({ k: "gone" }); return; }
      setPhase(b.status === "confirmed" ? { k: "standing", booking: b, policy: body.policy ?? null } : { k: "off", booking: b, justNow: false });
    } catch {
      setPhase({ k: "gone" });
    }
  }, [bookingId, fetchImpl]);
  useEffect(() => { void load(); }, [load]);

  const cancel = async () => {
    if (phase.k !== "standing" || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await fetchImpl("/api/book", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cancel: bookingId }),
      });
      if (!r.ok) {
        // A refusal under the owner's policy says which, and where to go; anything else is the old plain line.
        const why = ((await r.json().catch(() => null)) as { code?: string } | null)?.code;
        setErr(why ? refusalSentence(why) : "Could not cancel that booking.");
        return;
      }
      const body = (await r.json()) as { already?: boolean };
      setPhase({ k: "off", booking: phase.booking, justNow: body.already !== true });
    } catch {
      setErr("Could not reach the booking service.");
    } finally {
      setBusy(false);
    }
  };

  /** The times this booking could move to. Asked for only when the guest asks to move, and again after a time was taken. */
  const openTimes = async (booking: CancelFace, policy: PolicyFace, keep?: string) => {
    setPicked(null);
    setErr(keep ?? null);
    setPhase({ k: "times", booking, policy, slots: null });
    try {
      const r = await fetchImpl(`/api/book?cancel=${encodeURIComponent(bookingId)}&times=1`);
      if (!r.ok) throw new Error(String(r.status));
      const body = (await r.json()) as { booking?: CancelFace; policy?: PolicyFace; slots?: Slot[] };
      const b = body.booking ?? booking;
      // It changed while the page was open: cancelled elsewhere, or now past what the policy allows. The first screen says which.
      if (b.status !== "confirmed") { setPhase({ k: "off", booking: b, justNow: false }); return; }
      if (body.policy && !body.policy.canMove) { setErr(null); setPhase({ k: "standing", booking: b, policy: body.policy }); return; }
      setPhase({ k: "times", booking: b, policy: body.policy ?? policy, slots: Array.isArray(body.slots) ? body.slots : [] });
    } catch {
      setErr("Could not reach the booking service, so try again.");
      setPhase({ k: "standing", booking, policy });
    }
  };

  const move = async () => {
    if (phase.k !== "times" || picked === null || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await fetchImpl("/api/book", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ move: bookingId, startMs: picked, timezone: localZone() }),
      });
      const body = (await r.json().catch(() => null)) as { code?: string; startMs?: number; endMs?: number; confirmationSent?: boolean } | null;
      if (!r.ok) {
        const why = body?.code ?? "";
        // A time somebody else took is asked about again, with the reason kept above the fresh times. A refusal that no other
        // time would change goes back to the first screen, which says what can still be done.
        if (why === "TAKEN" || why === "NOT_OPEN") { await openTimes(phase.booking, phase.policy, refusalSentence(why)); return; }
        if (why === "TOO_LATE" || why === "NO_MOVES_LEFT" || why === "STARTED" || why === "NOT_STANDING") { await load(); setErr(refusalSentence(why)); return; }
        setErr(refusalSentence(why));
        return;
      }
      const now: CancelFace = { ...phase.booking, startMs: Number(body?.startMs ?? picked), endMs: Number(body?.endMs ?? picked) };
      setPhase({ k: "moved", booking: now, was: phase.booking, told: body?.confirmationSent === true });
    } catch {
      setErr("Could not reach the booking service, so try again.");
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
        <div className="screen-foot" />
      </div>
    );
  }

  if (phase.k === "moved") {
    const was = whenLine(phase.was);
    return (
      <div className="screen ruled bk-page">
        {/* What it did, and what the visitor holds now: the new time, whether the email went, and that the old hour is nobody's. */}
        <div className="pagehead">
          <PageHero title="Moved" lead={phase.told
            ? "Your meeting is at its new time and the old one is free again, and a new confirmation is on its way to your email."
            : "Your meeting is at its new time and the old one is free again, but the confirmation email could not be sent, so note the time below."} />
        </div>
        <Meeting name={b.name} when={when} zone={localZone()} />
        {was && <CoreSection title="It Was"><CoreLine mark={lineMark("history")} title={was} /></CoreSection>}
        <div className="core-sect bk-form">
          {/* The way back is the same door: the booking, with whatever the policy still allows said on it. */}
          <button type="button" className="btn btn-tertiary btn-block" onClick={() => { setErr(null); setPhase({ k: "loading" }); void load(); }}>Back to Your Booking</button>
        </div>
        <div className="screen-foot" />
      </div>
    );
  }

  if (phase.k === "times") {
    const back = () => { setErr(null); setPicked(null); setPhase({ k: "standing", booking: b, policy: phase.policy }); };
    const days = phase.slots ? byLocalDay(phase.slots) : [];
    const zone = localZone();
    if (phase.slots && days.length === 0) {
      return (
        <div className="screen ruled bk-page">
          <div className="pagehead"><PageHero title="No Other Times Open" lead="Nothing else is free in the next few weeks, so your booking stays as it is, and replying to your confirmation email reaches a person." /></div>
          <Meeting name={b.name} when={when} zone={zone} />
          <div className="core-sect bk-form">
            <button type="button" className="btn btn-tertiary btn-block" onClick={back}>Back to Your Booking</button>
          </div>
          <div className="screen-foot" />
        </div>
      );
    }
    return (
      <div className="screen ruled bk-page">
        <div className="pagehead">
          <PageHero title="Pick a New Time" lead={`Your booking stays as it is until you confirm, and times are shown in ${zoneSays(zone) || "your own time zone"}.`} />
        </div>
        <Meeting name={b.name} when={when} head="Now" />
        {picked === null && err && <div className="pad-x"><div className="input-error">{err}</div></div>}
        {phase.slots === null && <CoreSection title="Open Times"><SkeletonRows /></CoreSection>}
        {days.map((d) => (
          <CoreSection key={d.key} title={d.label} action={<span className="core-sect-note">{d.slots.length}</span>}>
            <div className="chip-row chip-wrap-row">
              {d.slots.map((s) => (
                <button key={s.startMs} type="button" className={"chip" + (picked === s.startMs ? " active" : "")} aria-pressed={picked === s.startMs}
                  onClick={() => { setPicked(s.startMs); setErr(null); }}>{timeLabel(s.startMs)}</button>
              ))}
            </div>
          </CoreSection>
        ))}
        {/* The confirm arrives with the choice and names it: the day and the time, so nobody moves a meeting to a time they misread. */}
        <div className="core-sect bk-form">
          {picked !== null && err && <div className="input-error">{err}</div>}
          {picked !== null && (
            <>
              <button type="button" className="btn btn-primary btn-block" onClick={() => void move()} disabled={busy}>
                {busy ? "Moving…" : `Move It to ${timeLabel(picked)}`}
              </button>
              <div className="bk-note">{dayLabel(picked)}</div>
            </>
          )}
          <button type="button" className="btn btn-tertiary btn-block" onClick={back} disabled={busy}>Keep It as It Is</button>
        </div>
        <div className="screen-foot" />
      </div>
    );
  }

  // THE BOOKING, AND WHAT CAN STILL BE DONE WITH IT. With a policy the sentence is the policy, said before either button is tried, and
  // a button the policy has closed is not drawn: the sentence says why and where to go instead. With none it is the page it always was.
  const policy = phase.policy;
  const canMove = policy?.canMove === true, canCancel = policy ? policy.canCancel : true;
  return (
    <div className="screen ruled bk-page">
      <div className="pagehead">
        {policy
          ? <PageHero title="Your Booking" lead={guestSentence(policy)} />
          : <PageHero title="Cancel This Booking" lead="The hour goes back on offer and the meeting comes off their calendar." />}
      </div>
      <Meeting name={b.name} when={when} zone={localZone()} />
      <div className="core-sect bk-form">
        {err && <div className="input-error">{err}</div>}
        {canMove && policy && (
          <button type="button" className="btn btn-primary btn-block" onClick={() => void openTimes(b, policy)} disabled={busy}>Move It to Another Time</button>
        )}
        {canCancel && (
          <button type="button" className={"btn btn-block " + (canMove ? "btn-tertiary" : "btn-primary")} onClick={() => void cancel()} disabled={busy}>
            {busy ? "Cancelling…" : "Cancel It"}
          </button>
        )}
      </div>
      <div className="screen-foot" />
    </div>
  );
}

/** The meeting, shown before any button: its name in large plain words, then its time on the visitor's clock as one line. Whose clock
 *  that is rides the line as its one grey while the meeting still stands. A time that did not survive the trip draws no line. */
function Meeting({ name, when, zone, head }: { name: string; when: string | null; zone?: string; head?: string }) {
  return (
    <CoreSection title={name}>
      {when && <CoreLine mark={lineMark("calendar")} title={when} facts={[head ?? (zone ? zoneSays(zone) : zone)]} />}
    </CoreSection>
  );
}

const localZone = (): string => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; }
};
