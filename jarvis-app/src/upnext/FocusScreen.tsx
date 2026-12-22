import { titleCase } from "../shared/casing";
import type { ReactNode } from "react";
import { Timer } from "../shared/icons";
import PageHeader from "../shared/PageHeader";

// FOCUS, THE ONE PLACE (Dave 2026-09-18: "why don't we combine focus and
// pick one and roll it all under focus (which needs a major facelift as
// well)... that massive pick one chip looks terrible").
//
// There were two surfaces answering the same question. Focus dealt one card
// with Start Now / Focus 15 Minutes / Done / Not This One. Pick One, a
// full-width red slab on the Tasks list, opened a Do This sheet with Just
// Fifteen / Just This One / Something Else / Not Now. Same pick, same four
// answers, two vocabularies and two shapes:
//
//   Just Fifteen   = Focus 15 Minutes
//   Something Else = Not This One
//   Not Now        = Close
//
// So the sheet is gone and this screen is what both doors open. Just This
// One was the only answer with no twin; it is a mode of the Tasks LIST, not
// of this screen, so it moved to that list's own options sheet.
//
// THE FACELIFT, and what was wrong:
//   - The card floated in the vertical middle of an empty screen, so the
//     first thing on it sat two thirds of the way down the phone. It starts
//     at the top now, under the control, where a screen starts.
//   - Next and Quick Wins were chips, and Music was a third chip that wrapped
//     onto its own row. They are a segmented control and a trailing chip on
//     ONE line.
//   - The card was centre-aligned, which nothing else in the app is.
//   - Three verbs of equal loudness. One filled primary, two quiet capsules
//     of equal width, one text button.
//   - The screen said nothing about the deck, so it read as empty. It now
//     says what is behind this card.
//
// THE WHOLE SCREEN (issue 108, Dave 2026-10-13: "the Focus card becomes the
// whole screen: Jarvis eyebrow with Due Today, the task title, a countdown,
// then the existing controls ... and the More Waiting count"). It was an
// overlay laid over the page's scroller, so the tab bar, the dock and the
// return pill stayed on top of it, and Today scrolled even a little made the
// card sit above the top edge with only its header left on screen
// (components.css, the Focus block, says how that is fixed). The face card
// opens with the app's eyebrow, "Jarvis", over its facts line (which is where
// "Due Today" already is), and the countdown sits between the title and the
// Start Now bar. Nothing else on the card moved or changed.
// ---------------------------------------------------------------------------

/** One fact of the reason. A tone is the Colour Key's (§AM): late is red,
 *  due today or tomorrow amber, a later due a neutral small-caps date. No
 *  tone is the line's one grey. */
export interface FocusReason {
  text: string;
  tone?: "red" | "warn" | "date";
}

export interface FocusFace {
  /** The area's name and its colour slot, for the dot. An empty name draws
   *  no area: a task with none says nothing about it. */
  areaName: string;
  areaSlot: string;
  /** Why this one, in the app's own clock words, one fact per reason. */
  reasons: FocusReason[];
  text: string;
}

/** Quick Wins progress: done of total, and the clock. */
export interface FocusWins {
  done: number;
  total: number;
  clock: string;
}

export interface FocusRunning {
  text: string;
  line: string;
  over: boolean;
}

/** THE COUNTDOWN between the title and the Start Now bar (issue 108). */
export interface FocusClock {
  /** The number, m:ss, from the app's own countdown helper. */
  text: string;
  /** What the number counts, in words: "Fifteen Minutes" before a block
   *  starts, "Left" while it runs, "15 Min Up" once it is up. */
  caption: string;
  /** True while a real block is on the clock for THIS card: it is a timer to
   *  a screen reader, and the running card above stops saying it a second
   *  time. False is the window the 15 Min button will run, not a ticking one. */
  live: boolean;
  /** The block is up: the caption wears the amber the running card used. */
  warn?: boolean;
}

export interface FocusScreenProps {
  mode: "next" | "wins";
  onMode: (m: "next" | "wins") => void;
  onClose: () => void;
  /** The card's face, or null when there is nothing to deal. */
  face: FocusFace | null;
  /** How many more are behind this one. Zero says so rather than lying. */
  waiting: number;
  /** Start Now leads only when there is a working surface to open. */
  onStartNow?: (() => void) | undefined;
  onFifteen?: (() => void) | undefined;
  /** 15 Min was tapped and the block has not begun yet: the capsule holds
   *  still, so a second tap cannot book a second block. */
  fifteenBusy?: boolean;
  onDone: () => void;
  doneBusy?: boolean;
  onSkip: () => void;
  /** The countdown on the face card, or null when there is nothing to count. */
  clock?: FocusClock | null;
  /** The block on the clock right now, with its three answers. */
  running?: FocusRunning | null;
  onRunDone?: (() => void) | undefined;
  onRunAgain?: (() => void) | undefined;
  onRunStop?: (() => void) | undefined;
  /** Quick Wins state. */
  wins?: FocusWins | null;
  /** The end of a Quick Wins run, or the end of the deck. */
  finale?: { title: string; sub: string } | null;
  onBackToNext: () => void;
  /** MusicChip, passed in so this screen stays free of storage. */
  music?: ReactNode;
  /** The guard's line, when it has one. */
  guard?: ReactNode;
}

export default function FocusScreen({
  mode, onMode, onClose, face, waiting, onStartNow, onFifteen, fifteenBusy, onDone, doneBusy,
  onSkip, clock, running, onRunDone, onRunAgain, onRunStop, wins, finale, onBackToNext,
  music, guard,
}: FocusScreenProps) {
  const leadsWithStart = mode === "next" && !!onStartNow;
  return (
    <div className="search-overlay ruled focus-screen">
      {/* THE PAGE'S OWN HEADER (Dave 2026-10-05, the review: "Focus starts at x=12, not the 20px gutter every other page uses,
          has no accent underline, and sits under a near-black band"). It was a hand-built .nav-bar with a .nav-large, which
          is the pushed-page chrome without the page's gutter or its stroke: the shared PageHeader is the one header, so the
          title sits on the 20px column with the signature stroke under it, the bar is the page's own colour, and Close is
          the bar's trailing word at the same inset as every other bar action. */}
      <PageHeader title="Focus" lead="One thing at a time, with the rest out of sight." actions={<button className="nav-action-text" data-layer-close onClick={onClose}>Close</button>} />

      {/* ONE LINE: the two ways to work, and the music. It was two rows,
          because Music was a chip in a wrapping chip row. */}
      <div className="pad-x focus-controls">
        <div className="segmented" role="group" aria-label="Focus views">
          <button type="button" className={"seg" + (mode === "next" ? " active" : "")}
            aria-pressed={mode === "next"} onClick={() => onMode("next")}>Next</button>
          <button type="button" className={"seg" + (mode === "wins" ? " active" : "")}
            aria-pressed={mode === "wins"} onClick={() => onMode("wins")}>Quick Wins</button>
        </div>
        {mode === "next" && music}
      </div>

      {/* Two facts, the separator drawn by CSS (§AM F3): the counts step up
          to white, the clock is a neutral time in small caps. */}
      {wins && (
        <div className="focus-run-line facts">
          <span className="fact"><b>{wins.done}</b> of <b>{wins.total}</b></span>
          <span className="fact date">{wins.clock} Left</span>
        </div>
      )}

      {/* WHAT IS ON THE CLOCK. It stays above the card, because a block that
          is running outranks a card proposing another one. */}
      {running && (
        <div className="pad-x">
          <div className="card focus-live">
            <div className="row">
              <div className="row-ico cat-bg-brand"><Timer className="ic" /></div>
              <div className="row-stack">
                <div className="conn-name truncate">{titleCase(running.text)}</div>
                {/* THE CLOCK SAYS IT ONCE. When the countdown below is this block's, it carries "Left" and "15 Min Up"
                    in its own caption; the line stays for a block running on a card that is not on the screen. */}
                {!clock?.live && <div className={"conn-meta" + (running.over ? " warn" : "")}>{running.line}</div>}
              </div>
            </div>
            <div className="focus-acts three">
              {onRunDone && <button className="btn btn-secondary" onClick={onRunDone}>Done</button>}
              {onRunAgain && <button className="btn btn-secondary" onClick={onRunAgain}>Another 15</button>}
              {onRunStop && <button className="btn btn-secondary" onClick={onRunStop}>Stop</button>}
            </div>
          </div>
        </div>
      )}

      <div className="pad-x focus-body">
        {finale ? (
          <div className="card pad focus-card">
            <div className="focus-task">{finale.title}</div>
            <div className="conn-meta">{finale.sub}</div>
            <div className="focus-acts">
              <button className="btn btn-secondary" onClick={onBackToNext}>Back to Next</button>
              <button className="btn btn-secondary" onClick={onClose}>Back to Today</button>
            </div>
          </div>
        ) : face ? (
          <>
            <div className="card pad focus-card">
              {/* THE KICKER (issue 108): the app's own eyebrow over the facts line, which is where "Due Today" is. The
                  card's own rule (.card.pad > .eyebrow) gives it its air; CSS makes it caps. */}
              <div className="eyebrow">HAiGEN</div>
              {(face.areaName || face.reasons.length > 0) && (
                <div className="facts">
                  {face.areaName && <span className="fact cat"><span className={"cd cat-bg-" + face.areaSlot} />{face.areaName}</span>}
                  {face.reasons.map((r) => (
                    <span key={r.text} className={"fact" + (r.tone ? " " + r.tone : "")}>{r.text}</span>
                  ))}
                </div>
              )}
              <div className="focus-task">{face.text}</div>
              {guard}
              {/* THE COUNTDOWN (issue 108). The number in the app's hero face, its words beside it in the one grey; the
                  separate spans keep each its own phrase, so no lowercase word ever stands behind a leading number. */}
              {clock && (
                <div className="focus-clock" {...(clock.live ? { role: "timer" } : {})}>
                  <span className="hero-num">{clock.text}</span>
                  <span className={"conn-meta" + (clock.warn ? " warn" : "")}>{clock.caption}</span>
                </div>
              )}
              {/* ONE FILLED ACTION. Next leads with the first step; Quick
                  Wins is a run of Done taps and leads with Done. */}
              {leadsWithStart
                ? <button className="btn btn-primary btn-block focus-go" onClick={onStartNow}>Start Now</button>
                : <button className="btn btn-primary btn-block focus-go" onClick={onDone} disabled={doneBusy}>Done</button>}
              {mode === "next" && (
                <div className="focus-acts skew">
                  {/* DONE FIRST, THE TIMER AFTER IT (2026-10-05): the answer that closes the loop leads and takes the room, the
                      15-minute timer is the icon capsule beside it, hugging its label. Not This One is the quiet line below. */}
                  {leadsWithStart && <button className="btn btn-secondary" onClick={onDone} disabled={doneBusy}>Done</button>}
                  {onFifteen && <button className="btn btn-secondary" aria-label="Focus 15 Minutes" onClick={onFifteen} disabled={fifteenBusy}><Timer className="ic" />15 Min</button>}
                </div>
              )}
              {mode === "next" && <button className="focus-skip" onClick={onSkip}>Not This One</button>}
            </div>
            {/* The screen used to say nothing about the rest, so one card in
                the middle of a black page read as the whole app being empty. */}
            <div className="focus-rest">
              {waiting > 0 ? <><b>{waiting}</b> More Waiting</> : "Last One Open"}
            </div>
          </>
        ) : (
          <div className="card pad focus-card">
            <div className="focus-task">Nothing Waiting</div>
            <div className="conn-meta">Enjoy It</div>
            <div className="focus-acts">
              <button className="btn btn-secondary" onClick={onClose}>Back to Today</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
