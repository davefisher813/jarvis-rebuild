import { KindGlyph } from "../../shared/anatomy";
import { useEffect, useState } from "react";
import { supabase } from "../../auth/supabaseClient";
import { useOptionalPeople } from "../../data/NotesProvider";
import { readWindowWithSource, type WindowClient, type WindowRead, type WindowRow } from "../window";
/** One empty window for every read that has not answered, so a reader keyed on it is not re-run by each draw. */
const NO_ROWS: WindowRow[] = [];
import { peopleForDerivation } from "../peopleFacts";
import { readConsolidation } from "../nightly";
import { daysSince } from "../recall";
import { readiness, watchingCount, READINESS_WINDOW_DAYS, type Readiness, type ReadinessState } from "../readiness";
import { readinessWord, toneForReadinessWord } from "./state";
import type { DerivePerson } from "../derive";
import type { Strand } from "./types";
import { pressable } from "../../shared/pressable";
import RowShell from "../RowShell";

// WHY IS THIS LIST NOT GROWING (Dave, 2026-09-06: "i dont see any trace of
// jarvis learning anything. theres 1 fact in what jarvis knows about me").
//
// Four completely different failures used to render as the same empty screen,
// and nobody, including the people who built it, could tell them apart:
//
//   a. not enough evidence yet,
//   b. enough evidence but a second condition unmet,
//   c. his events never reaching the server,
//   d. the day's pass never running.
//
// This panel separates them. It is an INSTRUMENT: it proposes nothing, writes
// nothing, gates nothing, and calls no AI, so it reads the same with the key
// missing and the plane in the air. Every number it prints is read back out
// of the modules that enforce it (brain/readiness.ts imports the gates from
// brain/derive.ts and today/planningPatterns.ts), so it cannot drift into
// telling him a threshold that is not the one in force.
//
// TWO FACES SINCE C-39 (Astra, 2026-09-12). What JARVIS Knows shows the
// "words" face: one word per detector (Known, Close, Waiting) and a receipt
// saying where the numbers went. The Learning Lab under Settings shows the
// "lab" face: the two evidence rows and every detector's have over need with
// the sentence saying what it still waits for. One read, one set of rows, two
// renderings, so the word on the Knows page and the number in the Lab can
// never disagree.

// THE READ, as a hook, so the Knows page, the Lab and the Brain's top bands
// make the same read through the same client with the same 30-day window.
// Anything else and one surface would be reporting on a different Brain
// than the one he has.
export interface ReadinessRead {
  rows: Readiness[];
  source: "server" | "local";
  /** Rows in the window, for the evidence line. */
  count: number;
  failed: boolean;
  loaded: boolean;
  /** The window itself, as read: what an old receipt's record is looked for in (strands/oldReceipt.ts). */
  window: WindowRow[];
}

/** THE LAST GOOD READ, kept by whoever outlives the screen (BrainFlow). The Brain hub remounts on every back from a
 *  page; without this its Needs You band was empty until the read came back, and when the read failed it stayed empty:
 *  Alfred 2026-10-04, "the row disappeared after back navigation". With it the hub paints what it knew at once and the
 *  fresh read replaces it. */
export interface ReadMemo { read?: WindowRead; people?: DerivePerson[] }

export function useReadiness(strands: Strand[], enabled = true, memo?: ReadMemo): ReadinessRead {
  const peopleSvc = useOptionalPeople();
  const [read, setRead] = useState<WindowRead | null>(memo?.read ?? null);
  const [people, setPeople] = useState<DerivePerson[]>(memo?.people ?? []);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void (async () => {
      try {
        const [w, folk] = await Promise.all([
          // The same read the detectors do, through the same client, with the
          // same 30-day window.
          readWindowWithSource(supabase as unknown as WindowClient | null, Date.now()),
          peopleForDerivation(peopleSvc),
        ]);
        if (!live) return;
        setRead(w);
        setPeople(folk);
        if (memo) { memo.read = w; memo.people = folk; }
      } catch {
        // Silent automation that fails renders a receipt, never nothing:
        // an instrument that goes blank when it breaks is the exact defect
        // this panel was built to end.
        // A read that fails keeps what the last good one said, rather than blanking the band.
        if (live && !memo?.read) setFailed(true);
      }
    })();
    return () => { live = false; };
  }, [peopleSvc, enabled]);

  const rows = read ? readiness(read.rows, strands, people, Date.now()) : [];
  return { rows, source: read?.source ?? "local", count: read?.rows.length ?? 0, failed, loaded: read !== null, window: read?.rows ?? NO_ROWS };
}

const STATE_CLASS: Record<ReadinessState, string> = {
  known: "rdy-good", ready: "rdy-good", close: "rdy-warn", waiting: "", muted: "rdy-off",
};

// The sentence under a detector is ONE text node. It used to go through Nums,
// which cuts it at every number and bolds the number, so "Needs 10 emails
// handled, with one 3-hour stretch holding 40 percent of them" was seven
// nodes, and a reader that takes each node and trims it (the evening audit's
// did) joined them as "Needs10emails handled, with one3-hour stretch...".
// This is a diagnostic page and its sentences are words first.
function Row({ label, why, slot, tone = "" }: { label: string; why: string; slot?: string; tone?: string }) {
  return (
    <div className="row rdy-row">
      <KindGlyph kind="insight" />
      <div className="row-grow">
        <div className="conn-name">{label}</div>
        <div className="rdy-why">{why}</div>
      </div>
      {slot !== undefined && <span className={"rdy-n " + tone}><b>{slot}</b></span>}
    </div>
  );
}

function DetectorRow({ r }: { r: Readiness }) {
  return (
    <div className="row rdy-row">
      <KindGlyph kind="insight" />
      <div className="row-grow">
        <div className="conn-name">{r.label}</div>
        {r.detail && <div className="rdy-why">{r.detail}</div>}
      </div>
      <span className={"rdy-n " + STATE_CLASS[r.state]}><b>{r.have}</b>/{r.need}</span>
    </div>
  );
}

// The words face (C-39): one word per detector, no numbers, and the receipt
// that says where the numbers went.
// C-38 fix (2026-09-13): `focused` marks the one row a Needs You tap named,
// so landing here reads as an answer to that specific tap instead of the
// same generic list every watching row used to open on.
function WordRow({ r, focused = false, onTell, onOpen }: { r: Readiness; focused?: boolean; onTell?: () => void; onOpen?: () => void }) {
  const w = readinessWord(r.state);
  const door = onOpen ?? onTell;
  return (
    // Row tap (Dave 2026-09-15, "I want all rows clickable"): a counting
    // detector has no fact to open yet, so any row says it outright.
    // Audit 2026-09-29: the row opens ITS DETAIL when the page gave it one; it
    // used to go straight to the Add One Thing form. Without onOpen (a caller
    // with no detail to show) it keeps saying it outright.
    //
    // CLEAN ROWS (Dave 2026-10-05, locked). Tell JARVIS sat on the row he had
    // tapped in from Needs You (Dave 2026-09-13: "I clicked on when you train
    // to mark it as a fact, and it pulled up a completely different fact").
    // That row is still marked (.rdy-row-focus), and Tell JARVIS is now its
    // sheet's primary and its swipe-left, on every row that can be told.
    //
    // THE SAME ROW AS THE FACTS BELOW IT (Dave 2026-10-05, the review: "Readiness rows look unlike the rows below them",
    // and "The Person You Email / Most" wrapped because the state word took a column of its own). Title across the whole
    // width, the state word and the count as its facts line, a chevron because every row opens its sheet.
    <RowShell verb={onTell ? { label: "Tell HAiGEN", run: onTell } : undefined}>
      <div id={"rdy-" + r.key} className={"row strand-row" + (focused ? " rdy-row-focus" : "")} {...(door ? pressable(door) : {})}>
        <KindGlyph kind="insight" />
        <div className="row-grow">
          <div className="conn-name">{r.label}</div>
          <div className="facts">
            <span className={"fact st " + toneForReadinessWord(w)}>{w}</span>
            <span className="fact">{watchingCount(r)}</span>
          </div>
        </div>
        {door && <div className="chev" />}
      </div>
    </RowShell>
  );
}

export default function ReadinessPanel({ read, today, variant = "words", focusKey, onTell, onOpen }: { read: ReadinessRead; today: string; variant?: "words" | "lab"; focusKey?: string; onTell?: (key: string) => void; onOpen?: (key: string) => void }) {
  // C-38 fix: land ON the row a Needs You tap named, the same "land on the
  // sentence, not the thread" pattern MessagesFlow uses for a deep-linked
  // message, rather than just opening the same list every watching row did.
  useEffect(() => {
    if (!focusKey) return;
    document.getElementById("rdy-" + focusKey)?.scrollIntoView({ block: "center" });
  }, [focusKey]);
  if (read.failed) {
    return (
      <>
        <div className="sh2 sh2-quiet"><span className="t">{variant === "lab" ? "The Evidence" : "Readiness"}</span></div>
        <div className="pad-x"><div className="card list-card-ruled">
          <Row label="Could Not Be Read" why="HAiGEN could not read your activity just now, so open this screen again on a connection" />
        </div></div>
      </>
    );
  }
  if (!read.loaded) return null;

  if (variant === "words") {
    // A ROW WITH NOTHING TO SAY SHOWS NOTHING (the round 2 review: five of eight rows read "Waiting, 0 of 10 ..." and looked like
    // a stub). A detector that has not seen a single thing yet has no progress to report, so those fold into ONE row, "5 Still
    // Waiting", that opens the list; every row that has begun, or has an answer, stays in the card on its own. The head still counts
    // all of them, and a Needs You tap that names a folded row opens the fold so the row it landed on is there to be marked.
    const idle = read.rows.filter((r) => r.state === "waiting" && r.have === 0);
    const shown = read.rows.filter((r) => !idle.includes(r));
    const wordRow = (r: Readiness) => <WordRow r={r} focused={r.key === focusKey} onTell={onTell ? () => onTell(r.key) : undefined} onOpen={onOpen ? () => onOpen(r.key) : undefined} key={r.key} />;
    return (
      <>
        <div className="sh2 sh2-quiet"><span className="t">Readiness</span><span className="n">{read.rows.length}</span></div>
        <div className="pad-x"><div className="card list-card-ruled shell-rows">
          {shown.map(wordRow)}
          {idle.length > 0 && (
            <details className="exp-more rdy-idle" open={idle.some((r) => r.key === focusKey) || undefined}>
              <summary>{idle.length + " Still Waiting"}</summary>
              {idle.map(wordRow)}
            </details>
          )}
          {/* Not a button: the Lab is three taps away under Settings and
              this page has no door into More. The line says where, which
              is the receipt's whole job. Title Case, and no arrows typed into it (Dave 2026-10-05, the review): the path is
              the one name the person will look for, so it is the one name it carries. */}
          <div className="receipt-line rdy-receipt"><span className="rl-t">The Numbers Behind These Live in Learning Lab</span></div>
        </div></div>
      </>
    );
  }

  const pass = readConsolidation();
  const passAge = pass ? daysSince(pass.day, today) : 0;
  const passWhy = !pass
    ? "No day recorded yet, but a quiet month looks the same, since the pass records only days it proposes"
    : passAge === 0
      ? "Ran today, and what it chose is offered on What HAiGEN Knows"
      : `Last recorded ${passAge} ${passAge === 1 ? "day" : "days"} ago, and it reviews once a local day, whenever the app is open`;

  return (
    <>
      <div className="sh2 sh2-quiet"><span className="t">The Evidence</span></div>
      <div className="pad-x"><div className="card list-card-ruled">
        <Row
          label={`The Last ${READINESS_WINDOW_DAYS} Days`}
          why={read.source === "server"
            ? "Read from your account, everything you have done on every device"
            : "This device only, not everything you have done"}
          slot={String(read.count)}
          tone={read.source === "server" ? "rdy-good" : "rdy-warn"}
        />
        <Row
          label="The Day's Pass"
          why={passWhy}
          slot={pass ? String(pass.keys.length) : undefined}
        />
      </div></div>

      <div className="sh2 sh2-quiet"><span className="t">What HAiGEN Is Watching</span><span className="n">{read.rows.length}</span></div>
      <div className="pad-x"><div className="card list-card-ruled">
        {read.rows.map((r) => <DetectorRow r={r} key={r.key} />)}
      </div></div>
    </>
  );
}
