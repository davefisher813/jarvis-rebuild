// THE ROOM (migration 0078, Dave's order of 18 December: "One chat room inside the app where Dave and the agents talk to each other").
// One thread, the chat's own bubbles: his on the right, each assistant's on the left with its name. He writes to everyone or to one
// assistant; an assistant reads the room when it checks in and writes back under its "Talk in the Room" tier. Nothing here acts on a
// record: a message is words, never a change (a change is an assistant's ask, which waits as his card).
//
// THE ROOM AS A WORKING SURFACE (Build 1, the merged free-reign list, Dec 21; round 2 as drawn after Duet's five marks). Above the talk:
// Who Is Here (each assistant's check-in, late in the warn colour), then the jobs as cards. Waiting for You is pinned first, its primary
// chip filled; Done Today follows, each with who took it, what changed, and Undo only where the record kept what Undo needs. A tap on a
// waiting card's words opens its full card (F5: the card carries the way to the full page). The cards come from 0082 (room_jobs).

import { kindMark } from "../shared/anatomy";
import { useEffect, useRef, useState } from "react";
import PageHeader from "../shared/PageHeader";
import { CoreGlyph, CoreSection } from "../core/CorePage";
import OptionsSheet from "../shared/OptionsSheet";
import { showToast } from "../shared/toast";
import { COMMAND_LINES } from "../substrate/commands/errors";
import HubFacts from "./HubFacts";
import { HUB_TITLE } from "./copy";
import { roomPost, type HubAgent, type RoomMessage, type RoomState, type RpcClient, type WorkRequest } from "./hubClient";
import { JOB_WORDS, doneCard, doneToday, waitingCard } from "./jobWords";
import type { JobUndo } from "../chat/tools/jobUndo";
import { ROOM_WORDS, bubbleWho, byDay } from "./hubWords";
import { clock12 } from "../shared/clock";
import { STATE_WORDS, flagLines, whoLines } from "./agentState";
import type { RoomFreshness } from "./useRoomRefresh";

const SEND = (
  <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
);

/** What the Room's job cards act through: the Hub's own request handlers, so a card here and the card on the Hub are one path. */
export interface RoomJobActions {
  waiting: readonly WorkRequest[];
  settled: readonly WorkRequest[];
  busy: string | null;
  onApprove: (r: WorkRequest) => void;
  onDecline: (r: WorkRequest) => void;
  onOpen: (r: WorkRequest) => void;
  onUndo: (r: WorkRequest, u: JobUndo) => void;
}

export default function RoomScreen({ client, room, agents, offline, onBack, onChanged, jobs, state = null, fresh = null, onFlag }: {
  client: RpcClient;
  room: readonly RoomMessage[];
  agents: readonly HubAgent[];
  offline: boolean;
  onBack: () => void;
  onChanged: () => void | Promise<void>;
  jobs?: RoomJobActions;
  /** The one state: presence and what needs a look. */
  state?: RoomState | null;
  /** Whether what is drawn is current; said only when it cannot be shown to be. */
  fresh?: RoomFreshness | null;
  onFlag?: (id: string, act: "happened" | "didNot" | "seen") => void;
}) {
  const live = agents.filter((a) => a.status !== "revoked");
  const [draft, setDraft] = useState("");
  const [to, setTo] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const toAgent = live.find((a) => a.connection_id === to) ?? null;
  // A private message never falls back to Everyone (Astra, blocker 6): whoever it was for is gone, so it is not sent, and his words stay.
  const toGone = to !== null && !toAgent;

  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [room.length]);

  const send = async () => {
    const body = draft.trim();
    if (!body || busy) return;
    if (offline) { showToast({ error: true, message: COMMAND_LINES.UNAVAILABLE }); return; }
    if (toGone) { showToast({ message: ROOM_WORDS.gone }); setPicking(true); return; }
    setBusy(true);
    const r = await roomPost(client, body, toAgent ? toAgent.connection_id : null);
    setBusy(false);
    if (!r.ok) { showToast({ error: true, message: COMMAND_LINES[r.code] }); return; }
    setDraft("");
    await onChanged();
  };

  const days = byDay(room);
  const now = new Date();
  const who = whoLines(live, state, now);
  const flags = flagLines(state, now);
  const waiting = (jobs?.waiting ?? []).map((r) => waitingCard(r, now));
  // Tyrion's follow-up (Dec 21): when something needs him, the decision comes first and the roster follows the jobs.
  const whoSection = who.length > 0 ? (
          <CoreSection title={JOB_WORDS.whoHead}>
            {who.map((w) => (
              <div key={w.id} className="core-line">
                <CoreGlyph mark={kindMark("assistant")} />
                <span className="core-line-body">
                  <span className="core-line-title">{w.name}</span>
                  <HubFacts facts={[w.state, w.at && { text: w.at, tone: "date" }]} wrap={false} />
                </span>
              </div>
            ))}
          </CoreSection>
  ) : null;
  const done = doneToday(jobs?.settled ?? [], now).map((r) => ({ r, c: doneCard(r, now) }));
  return (
    <div className="screen ruled chat-ruled hub-room">
      <PageHeader title={ROOM_WORDS.title} lead="You and your assistants, all in one conversation." back={HUB_TITLE} onBack={onBack} />
      <div className="chat-thread">
        {flags.length > 0 && (
          <div className="hub-room-day hub-jobs">
            <div className="day-divide">{STATE_WORDS.head}</div>
            {flags.map((f) => (
              <div key={f.id} className="hub-room-msg theirs hub-job" data-flag={f.id}>
                <div className="chat-bubble chat-jarvis">
                  <div className="chat-text">{f.lines[0]}</div>
                  {f.lines[1] && <div className="chat-text">{f.lines[1]}</div>}
                </div>
                <HubFacts facts={[f.at && { text: f.at, tone: "date" }]} wrap={false} />
                {onFlag && f.act !== "none" && (
                  <div className="chip-row chat-refs">
                    {f.act === "settle" ? <>
                      <button type="button" className="chip" disabled={!!jobs?.busy || offline} onClick={() => onFlag(f.id, "happened")}>{STATE_WORDS.happened}</button>
                      <button type="button" className="chip" disabled={!!jobs?.busy || offline} onClick={() => onFlag(f.id, "didNot")}>{STATE_WORDS.didNot}</button>
                    </> : <button type="button" className="chip" disabled={!!jobs?.busy || offline} onClick={() => onFlag(f.id, "seen")}>{STATE_WORDS.gotIt}</button>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {waiting.length === 0 && whoSection}
        {waiting.length > 0 && (
          <div className="hub-room-day hub-jobs">
            <div className="day-divide">{JOB_WORDS.waitingHead}</div>
            {waiting.map((c) => (
              <div key={c.id} className="hub-room-msg theirs hub-job hub-job-needs">
                <button type="button" className="chat-bubble chat-jarvis hub-job-open" onClick={() => jobs?.onOpen(c.request)}>
                  <div className="chat-text">{c.lines[0]}</div>
                  {c.lines[1] && <div className="chat-text">{c.lines[1]}</div>}
                </button>
                <HubFacts facts={[{ text: c.who }, c.at && { text: c.at, tone: "date" }]} wrap={false} />
                <div className="chip-row chat-refs">
                  <button type="button" className="chip chip-act" disabled={!!jobs?.busy || offline} onClick={() => jobs?.onApprove(c.request)}>{c.act}</button>
                  <button type="button" className="chip" disabled={!!jobs?.busy || offline} onClick={() => jobs?.onDecline(c.request)}>{JOB_WORDS.notNow}</button>
                </div>
              </div>
            ))}
          </div>
        )}
        {done.length > 0 && (
          <div className="hub-room-day hub-jobs">
            <div className="day-divide">{JOB_WORDS.doneHead}</div>
            {done.map(({ r, c }) => (
              <div key={c.id} className="hub-room-msg theirs hub-job">
                <div className="chat-bubble chat-jarvis">
                  <div className="chat-text">{c.lines[0]}</div>
                  {c.lines[1] && <div className="chat-text">{c.lines[1]}</div>}
                </div>
                <HubFacts facts={[{ text: c.who }, c.state, c.at && { text: c.at, tone: "date" }]} wrap={false} />
                {c.undo && (
                  <div className="chip-row chat-refs">
                    <button type="button" className="chip" disabled={!!jobs?.busy || offline} onClick={() => c.undo && jobs?.onUndo(r, c.undo)}>{JOB_WORDS.undo}</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {waiting.length > 0 && whoSection}
        {days.length === 0 && (
          <div className="empty-state">
            <div className="empty-title">{ROOM_WORDS.empty}</div>
            <div className="empty-sub">{ROOM_WORDS.emptySub}</div>
          </div>
        )}
        {days.map((d) => (
          <div key={d.day} className="hub-room-day">
            <div className="day-divide">{d.day}</div>
            {d.msgs.map((m) => {
              const mine = m.from_kind === "user";
              return (
                <div key={m.id} className={"hub-room-msg " + (mine ? "mine" : "theirs")}>
                  <div className={"chat-bubble " + (mine ? "chat-user" : "chat-jarvis")}><div className="chat-text">{m.body}</div></div>
                  {/* Who and when sit under the bubble, never on its fill: the grey on his Mono bubble would not read. */}
                  <HubFacts facts={[{ text: bubbleWho(m) ?? "" }, { text: clock12(new Date(m.at)), tone: "date" }]} />
                </div>
              );
            })}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="chat-inputbar hub-room-bar">
        {fresh && (fresh.behind || !fresh.live) && (
          <div role="status"><HubFacts wrap={false} facts={fresh.behind
            ? [{ text: STATE_WORDS.notCurrent, tone: "warn" }, fresh.readAt !== null && { text: STATE_WORDS.lastRead(clock12(new Date(fresh.readAt))) }]
            : [{ text: STATE_WORDS.slow }]} /></div>
        )}
        <button type="button" className="hub-room-to" aria-label={ROOM_WORDS.pickTo} onClick={() => setPicking(true)} disabled={live.length === 0 && !toGone}>
          {toAgent ? ROOM_WORDS.to(toAgent.display_name) : toGone ? ROOM_WORDS.chooseTo : ROOM_WORDS.toEveryone}
        </button>
        <div className="hub-room-line">
          <input className="input" placeholder={ROOM_WORDS.placeholder} value={draft} maxLength={4000}
            onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void send(); }} />
          <button className="convo-send chat-send" aria-label="Send" onClick={() => void send()} disabled={busy || draft.trim() === ""}>{SEND}</button>
        </div>
      </div>
      {picking && <OptionsSheet title={ROOM_WORDS.pickTo} onClose={() => setPicking(false)} rows={[
        { key: "everyone", icon: "everyone", label: ROOM_WORDS.everyone, value: to === null ? "Chosen" : undefined, onClick: () => { setTo(null); setPicking(false); } },
        ...live.map((a) => ({ key: a.connection_id, icon: "ai" as const, label: a.display_name, value: to === a.connection_id ? "Chosen" : undefined, onClick: () => { setTo(a.connection_id); setPicking(false); } })),
      ]} />}
    </div>
  );
}
