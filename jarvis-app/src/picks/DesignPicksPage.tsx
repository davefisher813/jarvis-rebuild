// DESIGN PICKS (Build Two, 22 December 2026, Alfred's ruling: "The catalog lives in the app ... the options can be the real parts running
// on his real phone instead of renders from a Linux box"). He taps an option and one of his own pages, with his own day on it, is redrawn
// that way in front of him. Nothing is picked when a card opens, nothing is signed by silence, and Sign shows the exact words first.
// Signing records his direct ruling (0074). It changes no page yet: moving pages is the queue's work, one place at a time.

import { useCallback, useEffect, useState } from "react";
import PageHeader from "../shared/PageHeader";
import { FormSheet, Group, ErrorLine } from "../shared/FormSheet";
import { CoreDoor, CoreLine, CoreLookContext, CorePage, CoreSection } from "../core/CorePage";
import ScheduleCore from "../schedule/ScheduleCore";
import SettingsPage from "../more/SettingsPage";
import type { EventItem } from "../schedule/types";
import { todayISO } from "../schedule/calendar";
import { useOptionalSchedule } from "../data/NotesProvider";
import { supabase } from "../auth/supabaseClient";
import { continuityOverview, publishRuling, type Ruling, type RpcClient } from "../hub/hubClient";
import { COMMAND_LINES } from "../substrate/commands/errors";
import { draftStore } from "../shared/draftStore";
import { usePushDepth } from "../shared/pushNav";
import { showToast } from "../shared/toast";
import { kindMark } from "../shared/anatomy";
import { NOT_MOVED } from "../core/exceptions";
import { filledSettingsIcon } from "../shared/filledIcons";
import { lineMark, type LineIcon } from "../shared/lineIcons";
import { shortDateFromMs } from "../shared/dateFormat";
import { PICKS, builtFrom, draftKey, lookWith, orderFor, orderWords, readDraft, scopeOf, signedKey, sourceRef, writeDraft, type OptionKey, type Pick, type SeenOn } from "./catalog";

export const PICK_WORDS = {
  title: "Design Picks",
  yours: "Waiting for You",
  signed: "Signed",
  unread: "Couldn’t Read What You Signed",
  sign: "Sign This",
  change: "Sign the Change",
  own: "Your Own Words",
  ownHint: "Say It Your Way",
  tapFirst: "Tap an Option, or Write Your Own",
  now: "How It Looks Now",
  ours: "Our Pick",
  notYet: "Not Signed Yet, Saved Where You Left Off",
  built: "In the App",
  unbuilt: "Signed, Not Built Yet",
  after: "Signed",
} as const;

const build = () => (typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev");
const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const signedOn = (r: Ruling) => `${PICK_WORDS.signed} ${shortDateFromMs(Date.parse(r.ruled_at))}`;
const nothing = () => {};
/** A design choice wears Appearance's own mark, as Settings draws it. */
const LOOK_MARK = { hue: "purple", glyph: filledSettingsIcon("appearance") };
// Each kind of screen that has not moved wears its own icon (Alfred's live check, 22 December 2026: "They get icons too").
const EXCEPTION_ICON: Record<string, LineIcon> = { "Writing Screens": "edit", "Screens in Use": "timer", "Pages Other People See": "globe", "Error and Admin Screens": "wrench" };
const COUNT: Record<number, string> = { 2: "Two", 3: "Three" };

export default function DesignPicksPage({ onBack, back = "System", client: given }: { onBack: () => void; back?: string; client?: RpcClient | null }) {
  const client: RpcClient | null = given === undefined ? supabase : given;
  const [rulings, setRulings] = useState<Ruling[]>([]);
  const [read, setRead] = useState<"reading" | "ok" | "failed">("reading");
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!client) { setRead("failed"); return; }
    const r = await continuityOverview(client);
    if (r.ok) { setRulings(r.value.rulings); setRead("ok"); } else setRead("failed");
  }, [client]);
  useEffect(() => { void load(); }, [load]);

  const pushCls = usePushDepth(open ? 3 : 2);
  const pick = PICKS.find((p) => p.id === open);
  if (pick) return <div className={pushCls}><PickScreen key={pick.id} pick={pick} rulings={rulings} canSign={read === "ok"} client={client} onBack={() => setOpen(null)} onSigned={load} /></div>;
  const left = PICKS.filter((p) => !orderFor(p, rulings)).length;
  return (
    <div className={pushCls}>
      <PageHeader title={PICK_WORDS.title} back={back} onBack={onBack} hero={<></>} />
      <CorePage kicker="How HAiGEN Looks" title={PICK_WORDS.title}
        lead={read === "failed" ? "What you already signed can't be read right now, so signing is off." : left === 0 ? "You have signed all of these." : `${left === 1 ? "One choice is" : COUNT[left] + " choices are"} yours to make, and each one is shown on your own pages.`}
        tools={read === "failed" && client ? <CoreDoor onClick={() => void load()}>Try Again</CoreDoor> : undefined}>
        <CoreSection title="Your Choices">
          {PICKS.map((p) => {
            const o = orderFor(p, rulings);
            const key = signedKey(p, rulings);
            return <CoreLine key={p.id} mark={LOOK_MARK} title={p.title} onOpen={() => setOpen(p.id)}
              facts={!o && read === "ok" && draftStore(draftKey(p)).read() ? ["Started, Not Signed"] : o ? [signedOn(o), key ? p.options.find((x) => x.key === key)?.name : PICK_WORDS.own, builtFrom(p, rulings) ? PICK_WORDS.built : PICK_WORDS.unbuilt] : [read === "failed" ? PICK_WORDS.unread : read === "ok" ? PICK_WORDS.yours : null]} />;
          })}
        </CoreSection>
        <CoreSection title="Pages Moved Over">
          {/* Full Day keeps its own line by name (Alfred, 22 December 2026), above the pages that have not moved, because it has. */}
          <CoreLine mark={lineMark("calendar")} title="Full Day" facts={["Now on Your Signed Picks"]} />
          <CoreLine mark={LOOK_MARK} title="Every Page but These" facts={["Your Three Signed Picks"]} />
          {NOT_MOVED.map((n) => <CoreLine key={n.name} mark={lineMark(EXCEPTION_ICON[n.name] ?? "info")} title={n.name} facts={[n.short]} />)}
        </CoreSection>
      </CorePage>
    </div>
  );
}

/** One of his own pages, drawn with a look. Looking only: nothing on it can be tapped, so no option is judged by accident of a tap. */
function LivePage({ page, whole }: { page: SeenOn; whole: boolean }) {
  const svc = useOptionalSchedule();
  const [events, setEvents] = useState<EventItem[]>([]);
  useEffect(() => {
    let on = true;
    svc?.listDisplayEvents().then((e) => { if (on) setEvents(e); }).catch(() => {});
    return () => { on = false; };
  }, [svc]);
  const today = todayISO();
  return (
    <div className={"pk-page" + (whole ? " pk-whole" : "")} ref={(el) => { if (el) el.setAttribute("inert", ""); }} aria-hidden="true">
      {page === "mixed" ? <MixedList /> : page === "schedule"
        ? <ScheduleCore today={today} dateLong={new Date(today + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
            events={events} nowHHMM={nowHHMM()} onOpenEvent={nothing} onOpenPlanner={nothing} onNew={nothing} />
        : <SettingsPage onNavigate={nothing} />}
    </div>
  );
}

/** Five kinds of thing in one list, the case a small icon or a colour tile is for. Sample lines, and the page says so. */
function MixedList() {
  return (
    <CorePage kicker="Sample List" title="Needs You" lead="Five different kinds of thing, in one list.">
      <CoreSection title="Today">
        <CoreLine mark={kindMark("mail")} title="Reply to Sam" facts={["Email"]} onOpen={nothing} />
        <CoreLine mark={kindMark("task")} title="Call the Printer" facts={["Due Today"]} onOpen={nothing} />
        <CoreLine mark={kindMark("event")} title="Dentist" facts={["2:00 PM", "Oak Avenue"]} onOpen={nothing} />
        <CoreLine mark={kindMark("note")} title="Practice Plan" facts={["Edited Yesterday"]} onOpen={nothing} />
        <CoreLine mark={kindMark("person")} title="Jordan" facts={["Birthday Tomorrow"]} onOpen={nothing} />
      </CoreSection>
    </CorePage>
  );
}

const SEEN: Record<SeenOn, string> = { schedule: "See It on Schedule", settings: "See It on Settings", mixed: "See It on a Mixed List" };

function PickScreen({ pick, rulings, canSign, client, onBack, onSigned }: {
  pick: Pick; rulings: readonly Ruling[]; canSign: boolean; client: RpcClient | null; onBack: () => void; onSigned: () => Promise<void>;
}) {
  const draft = draftStore(draftKey(pick));
  const [{ key, typed }, setLeft] = useState(() => readDraft(pick, draft.read()));
  const keep = (d: { key: OptionKey | null; typed: string }) => { setLeft(d); draft.write(writeDraft(d)); };
  const [page, setPage] = useState<SeenOn>("schedule");
  const pages: SeenOn[] = pick.part === "line" ? ["schedule", "mixed", "settings"] : ["schedule", "settings"];
  const next = pages[(pages.indexOf(page) + 1) % pages.length]!;
  const [whole, setWhole] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const old = orderFor(pick, rulings);
  const shown = pick.options.find((o) => o.key === key);
  const ours = pick.options.find((o) => o.key === pick.ours)!;
  const words = orderWords(pick, key, typed);
  const ready = canSign && words.length > 0;

  const sign = async () => {
    if (!client || !ready || busy) return;
    setBusy(true); setError(null);
    const r = await publishRuling(client, {
      scope: scopeOf(pick), title: pick.title, words, source_ref: sourceRef(pick, key, page, build()),
      ...(old ? { supersedes_id: old.id, replaces_part: old.words.slice(0, 1000) } : {}),
    });
    setBusy(false);
    if (!r.ok) { setError(COMMAND_LINES[r.code]); return; }
    draft.clear(); setSheet(false);
    await onSigned();
    showToast({ message: PICK_WORDS.after });
    onBack();
  };

  return (
    <div className="screen core-page pk-screen">
      <PageHeader title={pick.title} back={PICK_WORDS.title} onBack={onBack} hero={<></>} />
      <section className="core-hero pk-hero">
        <h1 className="core-title">{pick.title}</h1>
        <p className="core-lead">{pick.ask}</p>
      </section>
      <div className="pk-bar">
        <div className="segmented" role="group" aria-label={pick.title}>
          {pick.options.map((o) => (
            <button key={o.key} type="button" className={"seg" + (key === o.key ? " active" : "")} aria-pressed={key === o.key} aria-label={`${o.key}, ${o.name}`} onClick={() => keep({ key: key === o.key ? null : o.key, typed })}>{o.key}</button>
          ))}
        </div>
        <div className="pk-shown" aria-live="polite">
          <span className="pk-name">{shown ? shown.name : PICK_WORDS.now}</span>
          {shown && <span className="pk-note">{shown.tradeoff}</span>}
        </div>
      </div>
      <CoreLookContext.Provider value={lookWith(pick, key, rulings)}><LivePage page={page} whole={whole} /></CoreLookContext.Provider>
      <div className="core-tools pk-doors">
        <CoreDoor onClick={() => setWhole(!whole)}>{whole ? "Show Less" : "Show the Whole Page"}</CoreDoor>
        <CoreDoor onClick={() => setPage(next)}>{SEEN[next]}</CoreDoor>
      </div>
      <CoreSection title={PICK_WORDS.ours}>
        <CoreLine mark={LOOK_MARK} title={`${ours.key}, ${ours.name}`} facts={[pick.why]} />
        <CoreLine mark={lineMark("info")} title="The Catch" facts={[ours.tradeoff]} />
        <CoreLine mark={lineMark("layers")} title={`Used on About ${pick.usedOn} Screens`} />
      </CoreSection>
      <CoreSection title={PICK_WORDS.own}>
        <textarea className="msg-textarea pk-own" rows={3} maxLength={1500} value={typed} placeholder={PICK_WORDS.ownHint} aria-label={PICK_WORDS.own}
          onChange={(e) => keep({ key, typed: e.target.value })} />
      </CoreSection>
      <div className="pad-x pk-sign">
        <button type="button" className="btn btn-primary btn-block" disabled={!ready} onClick={() => { setError(null); setSheet(true); }}>{old ? PICK_WORDS.change : PICK_WORDS.sign}</button>
        <p className="pk-note">{!canSign ? PICK_WORDS.unread : words ? PICK_WORDS.notYet : PICK_WORDS.tapFirst}</p>
      </div>
      <div className="screen-foot" />
      {sheet && (
        <FormSheet title={pick.title} saveLabel={busy ? "Signing…" : error ? "Try Again" : "Sign"} saveDisabled={busy} onCancel={() => setSheet(false)} onSave={() => void sign()}>
          <Group label="This Will Be Recorded"><div className="row"><div className="row-grow pk-words">{words}</div></div></Group>
          {old && <Group label="It Replaces"><div className="row"><div className="row-grow pk-words">{old.words}</div></div></Group>}
          <ErrorLine text={error} />
        </FormSheet>
      )}
    </div>
  );
}
