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
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import SkeletonRows from "../shared/SkeletonRows";
import PageHeader from "../shared/PageHeader";
import { CoreGlyph, CoreSection } from "../core/CorePage";
import OptionsSheet from "../shared/OptionsSheet";
import { overTryAgain, COMMAND_LINES } from "../substrate/commands/errors";
import HubFacts from "./HubFacts";
import { HUB_TITLE } from "./copy";
import { type HubAgent, type RoomMessage, type RoomState, type RpcClient, type WorkRequest } from "./hubClient";
import { JOB_WORDS, doneCard, doneToday, waitingCard } from "./jobWords";
import type { JobUndo } from "../chat/tools/jobUndo";
import type { DeleteUndo } from "./deleteRequest";
import { ROOM_WORDS, bubbleWho, byDay } from "./hubWords";
import { useKeepFoot } from "../shared/useKeepFoot";
import { clock12 } from "../shared/clock";
import { STATE_WORDS, flagLines, whoLines } from "./agentState";
import type { RoomFreshness } from "./useRoomRefresh";
import ChatBox, { type ChatBoxHandle } from "../box/ChatBox";
import { MessageMarks, useMessageMenu } from "../chat/MessageMenu";
import { quoteOf } from "../chat/types";
import { useLongPress } from "../shared/useLongPress";
import { picks, pickKey, roomDoors, withDoor, REACH_WORDS, type Door } from "./doors";
import { useRoomMarksSync } from "./roomMarksSync";
import RowMenuButton from "../shared/RowMenuButton";
import { usePicture } from "../box/usePicture";
import { readBox, type BoxFile } from "../box/keep";
import type { Sent } from "../box/ChatBox";
import type { Note } from "../box/BoxNote";
import { heldAlready, hearOutbox, openOutbox, outbox, post, take, tryAgain, tryNow, type Outgoing } from "../box/outbox";
import { mark } from "../box/trace";
import { splitBody, type RoomFile } from "../box/roomBody";
import { useFileStore, useUserId } from "../data/NotesProvider";
import { useFileUrl } from "../files/useFileUrl";
import { keepRoomAnswer, roomAnswers, roomCan } from "./roomCan";
import { roomView, type RoomLineMsg } from "./roomEdits";
import { useRoomLine } from "./roomLine";
import RoomTools from "./RoomTools";

/** What the Room's job cards act through: the Hub's own request handlers, so a card here and the card on the Hub are one path. */
export interface RoomJobActions {
  waiting: readonly WorkRequest[];
  settled: readonly WorkRequest[];
  busy: string | null;
  onApprove: (r: WorkRequest) => void;
  onDecline: (r: WorkRequest) => void;
  onOpen: (r: WorkRequest) => void;
  onUndo: (r: WorkRequest, u: JobUndo | DeleteUndo) => void;
}

// THE ROOM AT THE FRONT (Dave, 22 December 2026, 11:38 PM: "They're going to go okay let me go in there and use all my agents in one place."
// "It should be at the center."). Beside the conversation, one tap away on the same screen (shell/FrontSwitch.tsx): no page header, the
// agents by name above the box, and the box where the conversation's box stands.
export default function RoomScreen({ front, closed = null, client, room, agents, offline, onBack, onChanged, jobs, state = null, fresh = null, onFlag }: {
  /** Drawn beside the conversation: the way to connect an agent, for someone who has none yet. */
  front?: { onConnect: () => void };
  /** Not open yet: still reading, or out of reach with the way to try again. */
  closed?: "loading" | { line: string; retry: () => void } | null;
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
  const [dock, setDock] = useState<HTMLElement | null>(() => (front ? document.getElementById("chat-dock-host") : null));
  useLayoutEffect(() => { if (front) setDock(document.getElementById("chat-dock-host")); }, [!!front]);
  const owner = useUserId() ?? "local";
  const store = useFileStore();
  const boxKey = `room:${owner}`;
  // Who it is for is kept with the words (box/keep.ts): a private line never comes back addressed to everyone.
  const [picked, setPicked] = useState(() => readBox(boxKey).to ?? null);
  const to = picked?.id ?? null, seat = picked?.seat ?? null;
  const setTo = (id: string | null, name = live.find((a) => a.connection_id === id)?.display_name ?? "One Assistant", named: string | null = null) =>
    setPicked(id === null ? null : { id, name, ...(named ? { seat: named } : {}) });
  // WHO HE IS TALKING TO (27 December 2026, hub/doors.ts): each named agent is one he can pick, and a connection several of them share is
  // shown as them. The names and what his message does on the way to each are the server's own (its doors, and who is here), read when the
  // Room opens and when his assistants change. A server that has no doors to tell draws his assistants as it did.
  // His stars, pins and reactions on Room messages go with him to his other phone (0113, hub/roomMarksSync.ts). A server without it
  // is asked once and they stay on this phone, as before.
  useRoomMarksSync(client, owner);
  const [doors, setDoors] = useState<Door[] | null>(null);
  useEffect(() => { let on = true; void roomDoors(client).then((d) => { if (on) setDoors(d); }, () => {}); return () => { on = false; }; }, [client, live.length]);
  const choices = useMemo(() => picks(live, doors, state), [agents, doors, state]);
  const toKey = to === null ? null : pickKey(to, seat);
  const chosen = choices.find((c) => c.key === toKey) ?? null;
  const [picking, setPicking] = useState(false);
  const [askTo, setAskTo] = useState(false);
  const box = useRef<ChatBoxHandle>(null);
  // A reply in the Room is a quote at the head of his own box: he reads it, writes under it and sends it himself.
  const reply = useCallback((who: string, text: string) => {
    const had = box.current?.draft();
    if (!had) return;
    box.current?.give({ ...had, text: `> ${who}: ${quoteOf(text)}\n${had.text}` }, true);
    box.current?.focus();
  }, []);
  const end = useRef<HTMLDivElement>(null);
  const toAgent = live.find((a) => a.connection_id === to) ?? null;
  // A private message never falls back to Everyone (Astra, blocker 6): whoever it was for is gone, so it is not sent, and his words stay.
  const toGone = to !== null && !toAgent && !closed;
  // Addressed to a connection that is shown as its named agents (a name the server would not take, or a draft from before there were names):
  // nobody is picked, and it is not sent until he picks, the same as an assistant that is gone.
  const orphan = to !== null && !!toAgent && seat === null && !chosen;

  // WHAT HE SENT, UNTIL IT IS THERE (box/outbox.ts). The list does the sending; this draws it. A message the Room now holds is the Room's to draw.
  const sent = useSyncExternalStore(hearOutbox, outbox);
  useEffect(() => { for (const o of sent) mark(o.id, "shown"); }, [sent]);
  const changed = useRef(onChanged); changed.current = onChanged;
  useEffect(() => { openOutbox(owner, client, store, () => void changed.current()); }, [owner, client, store]);
  const held = useMemo(() => new Set(room.map((m) => m.id)), [room]);
  useEffect(() => { for (const o of sent) if (o.state === "sent" && o.msg && held.has(o.msg)) take(o.id); }, [sent, held]);
  // The Room has just answered: what was waiting for its next try goes now.
  const readAt = fresh?.readAt ?? null, behind = !!fresh?.behind;
  useEffect(() => { if (readAt && !behind) tryNow(); }, [readAt, behind, room]);
  const landed = useMemo(() => heldAlready(sent, room), [sent, room]);
  // His edit of a message, or his taking one back, is never a line of its own: it is read into the line it is about (hub/roomEdits.ts).
  const mine = sent.filter((o) => !o.about && !(o.msg && held.has(o.msg)) && !landed.has(o.id));
  // A send that failed goes back in the box, and the arrow is the retry. If he has started on something else it waits in the thread with its own.
  // It keeps its id: sent again as it was, it is the same message, and the Room can never hold it twice.
  const [back, setBack] = useState<string | null>(null);
  useEffect(() => {
    const o = sent.find((x) => x.state === "failed" && !x.about);
    if (!o || o.parts || !box.current?.give({ text: o.text, files: o.files, was: { id: o.id, text: o.text, files: o.files.map((f) => f.id), to: o.to, ...(o.seat && o.why !== "SEAT_GONE" ? { seat: o.seat } : {}) } })) return;
    // A named agent the server would not take: his words are back, addressed to that agent's assistant, and the line says why.
    if (o.why === "SEAT_GONE") setTo(o.to); else setTo(o.to, o.toName ?? undefined, o.seat ?? null);
    take(o.id);
    setBack(o.why === "FILE_GONE" ? ROOM_WORDS.fileGone : o.why === "FILE_REFUSED" ? ROOM_WORDS.fileRefused : o.why === "SEAT_GONE" ? ROOM_WORDS.seatGone : ROOM_WORDS.back);
  }, [sent]);

  // At the front a new message never pulls him down while he reads (useKeepFoot); his own always shows.
  useKeepFoot(end, !!front);
  // The first messages, and his own when he sends one. Never a count: the Room hands over its last hundred, and the one that drops off is not news.
  const newest = mine.at(-1)?.id;
  useLayoutEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [room.length > 0, newest]);

  const name = orphan ? null : (toAgent ? (seat ? picked?.name : null) ?? toAgent.display_name : null) ?? (closed ? picked?.name : null) ?? null;
  // Still opening, or out of reach: the box is there all the same, and what he sends waits its turn.
  const people = live.length > 0 || !picked ? choices.map((c) => ({ key: c.key, id: c.id, name: c.name, seat: c.seat })) : [{ key: pickKey(picked.id, seat), id: picked.id, name: picked.name, seat }];
  const target = useRef({ to, name, toGone, seat, orphan }); target.current = { to, name, toGone, seat, orphan };
  // WHO CAN DO THIS (hub/roomCan.ts): his words go to the Room as always, and the app answers beside them from his tiers as read here.
  const [answers, setAnswers] = useState(() => roomAnswers(owner));
  const stale = offline || behind || fresh?.live === false;
  const known = useRef({ agents, room, state, behind: stale }); known.current = { agents, room, state, behind: stale };
  const send = useCallback((m: Sent) => {
    const t = target.current;
    if (t.toGone || t.orphan) { setAskTo(true); if (t.toGone || !front) setPicking(true); return false; }
    setBack(null); setAskTo(false);
    post({ text: m.text, files: m.files, to: t.to, toName: t.name, ...(t.seat ? { seat: t.seat } : {}) }, m.again && m.again.to === t.to && (m.again.seat ?? null) === t.seat ? m.again.id : undefined);
    const k = known.current, can = m.text.trim() ? roomCan(m.text, k.agents, k.room, k.state, !k.behind) : null;
    if (can) setAnswers(keepRoomAnswer(owner, can));
    return true;
  }, [owner]);

  const note: Note | null = askTo && (toGone || orphan) ? { id: "gone", text: ROOM_WORDS.gone, onAway: () => setAskTo(false) } : back ? { id: "back", text: back, onAway: () => setBack(null) } : null;
  const lines = useMemo(() => roomView(room, sent), [room, sent]);
  const days = useMemo(() => byDay([...lines, ...answers].sort((x, y) => x.at.localeCompare(y.at))), [lines, answers]);
  const now = new Date();
  // A connection several named agents share is shown as them here too, each by whether its own session is holding the line.
  const who = whoLines(live, state, now).flatMap((w) => {
    const named = choices.filter((c) => c.id === w.id && c.seat);
    // 0110: an assistant that is away and whose door the server says cannot work yet reads so, never as merely away.
    if (named.length === 0) return [withDoor(w, choices.find((c) => c.id === w.id))];
    return named.map((c) => withDoor({ ...w, id: c.key, name: c.name, ...(c.reach === "here" ? (w.state.text.startsWith("Here") ? {} : { state: { text: "Here Now" }, at: "" }) : w.state.text.startsWith("Here") ? { state: { text: "Away" }, at: "" } : {}) }, c));
  });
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
      {!front && <PageHeader title={ROOM_WORDS.title} lead="You and your assistants, all in one conversation." back={HUB_TITLE} onBack={onBack} />}
      <RoomTools client={client} lines={lines} />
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
        {days.length === 0 && mine.length === 0 && (closed === "loading" ? <SkeletonRows rows={4} /> : closed ? (
          <div className="empty-state">
            <div className="empty-title">{overTryAgain(closed.line)}</div>
            <button type="button" className="btn btn-secondary" onClick={closed.retry}>Try Again</button>
          </div>
        ) : front && live.length === 0 ? <NoAgents onConnect={front.onConnect} /> : (
          <div className="empty-state">
            <div className="empty-title">{ROOM_WORDS.empty}</div>
            <div className="empty-sub">{ROOM_WORDS.emptySub}</div>
          </div>
        ))}
        {days.map((d) => <RoomDay key={d.day} day={d.day} msgs={d.msgs} onReply={reply} />)}
        {mine.map((o) => <Going key={o.id} o={o} offline={offline} />)}
        <div ref={end} />
      </div>
      {!(front && live.length === 0 && !closed) && ((bar: ReactNode) => dock ? createPortal(bar, dock) : bar)(<div className={"" + (front ? "ruled chat-dock hub-room-front" : "chat-dock hub-room-bar")}>
        {fresh && (fresh.behind || !fresh.live) && (
          <div role="status" className={"room-update" + (front ? " room-fresh" : "")}><HubFacts wrap={false} facts={fresh.behind
            ? [{ text: STATE_WORDS.notCurrent, tone: "warn" }, fresh.readAt !== null && { text: STATE_WORDS.lastRead(clock12(new Date(fresh.readAt))) }]
            : [{ text: STATE_WORDS.slow }]} />
            {!offline && !closed && fresh.refresh && <button type="button" className="box-live-act" onClick={fresh.refresh}>Refresh</button>}
          </div>
        )}
        <ChatBox ref={box} boxKey={boxKey} to={picked} label={ROOM_WORDS.placeholder} placeholder={name ? ROOM_WORDS.message(name) : ROOM_WORDS.placeholder} onSend={send} note={note}
          above={front && !toGone ? <><div className="chip-row hub-room-who" role="group" aria-label={ROOM_WORDS.pickTo}>
          {[{ key: "everyone", id: null as string | null, name: ROOM_WORDS.everyone as string, seat: null as string | null }, ...people].map((a) => {
            const on = a.id === null ? to === null : toKey === a.key;
            return <button key={a.key} type="button" className={"chip" + (on ? " active" : "")} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={() => setTo(a.id, a.id === null ? undefined : a.name, a.seat)}>{a.name}</button>;
          })}
        </div>{chosen?.reach && <div className="hub-room-reach" data-reach={chosen.reach}><HubFacts wrap={false} facts={[{ text: REACH_WORDS[chosen.reach] }]} /></div>}</> : <button type="button" className="hub-room-to" aria-label={ROOM_WORDS.pickTo} onClick={() => setPicking(true)} disabled={live.length === 0 && !toGone}>
          {toGone || orphan ? ROOM_WORDS.chooseTo : toAgent ? ROOM_WORDS.to(name ?? toAgent.display_name) : ROOM_WORDS.toEveryone}
        </button>} />
      </div>)}
      {picking && <OptionsSheet title={ROOM_WORDS.pickTo} onClose={() => setPicking(false)} rows={[
        { key: "everyone", icon: "everyone", label: ROOM_WORDS.everyone, value: to === null ? "Chosen" : undefined, onClick: () => { setTo(null); setPicking(false); } },
        ...choices.map((c) => ({ key: c.key, icon: "ai" as const, label: c.name, value: toKey === c.key ? "Chosen" : c.reach ? REACH_WORDS[c.reach] : undefined, onClick: () => { setTo(c.id, c.name, c.seat); setPicking(false); } })),
      ]} />}
    </div>
  );
}

/** One day of the thread. It is drawn again only when its messages change, never because of the box. */
const RoomDay = memo(function RoomDay({ day, msgs, onReply }: { day: string; msgs: RoomLineMsg[]; onReply: (who: string, text: string) => void }) {
  return <div className="hub-room-day">
    <div className="day-divide">{day}</div>
    {msgs.map((m) => <RoomLine key={m.id} m={m} onReply={onReply} />)}
  </div>;
}, (a, b) => a.day === b.day && a.msgs.length === b.msgs.length && a.msgs.every((m, i) => m.id === b.msgs[i]!.id && m.body === b.msgs[i]!.body && m.edited === b.msgs[i]!.edited && m.trouble?.id === b.msgs[i]!.trouble?.id));

/** One message. A hold on it (or its button, for a keyboard and VoiceOver) opens what he can do with it: the same menu as a message in
 *  his own conversation (chat/MessageMenu.tsx). How each thing is done in the Room, whose record is append-only, is hub/roomLine.tsx. */
function RoomLine({ m, onReply }: { m: RoomLineMsg; onReply: (who: string, text: string) => void }) {
  const mine = m.from_kind === "user", { text, files } = splitBody(m.body);
  const who = mine ? "You" : bubbleWho(m) ?? "An Assistant";
  const bubble = useRef<HTMLDivElement>(null);
  const line = useRoomLine(m, who, text, () => onReply(who, text));
  const acts = useMessageMenu(line.as, { el: () => bubble.current, room: line.room });
  const press = useLongPress({ enabled: !!text, onLongPress: acts.open });
  return <div className={"hub-room-msg " + (mine ? "mine" : "theirs")} data-mid={m.id}>
    <div ref={bubble} className={"chat-bubble " + (mine ? "chat-user" : "chat-jarvis")}
      {...(text ? { onTouchStart: press.onTouchStart, onTouchMove: press.onTouchMove, onTouchEnd: press.onTouchEnd, onTouchCancel: press.onTouchCancel, onClickCapture: press.onClickCapture, onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); acts.open(); } } : {})}>
      {text && <div className="chat-text">{text}</div>}
      {files.map((f) => <SentFile key={f.url} f={f} />)}
      <MessageMarks m={line.as} onMark={line.onMark} />
    </div>
    {/* Who and when sit under the bubble, never on its fill: the grey on his Mono bubble would not read. */}
    <HubFacts facts={[{ text: bubbleWho(m) ?? "" }, { text: clock12(new Date(m.at)), tone: "date" }]} />
    {line.under}
    {text && <span className="chat-row-menu hub-room-menu"><RowMenuButton what={mine ? "Your Message" : `${who}'s Message`} onMenu={acts.open} /></span>}
    {acts.sheets}
  </div>;
}

function SentFile({ f }: { f: RoomFile }) {
  const src = useFileUrl(useFileStore(), f.path ?? undefined) ?? f.url;
  return <a className="room-file" href={src} target="_blank" rel="noreferrer">{f.picture ? <img src={src} alt={f.name} loading="lazy" /> : f.name}</a>;
}

/** One he has sent that the Room does not hold yet. */
function Going({ o, offline }: { o: Outgoing; offline: boolean }) {
  const line = o.state === "failed" ? ROOM_WORDS.notSent : offline && o.state === "waiting" ? ROOM_WORDS.waiting : o.state === "sent" ? ROOM_WORDS.sent
    : o.next || o.tries > 1 ? ROOM_WORDS.trying : o.files.some((f) => !f.line) ? ROOM_WORDS.uploading : o.slow ? ROOM_WORDS.still : ROOM_WORDS.sending;
  return <div className="hub-room-msg mine" data-state={o.state}>
    <div className="chat-bubble chat-user">{o.text && <div className="chat-text">{o.text}</div>}{o.files.map((f) => <GoingFile key={f.id} f={f} />)}</div>
    <HubFacts facts={[o.toName && { text: ROOM_WORDS.to(o.toName) }, { text: line, ...(o.state === "failed" ? { tone: "warn" as const } : {}) }]} />
    {o.state === "failed" && <div className="chip-row chat-refs"><button type="button" className="chip chip-act" onClick={() => tryAgain(o.id)}>Try Again</button>
      <button type="button" className="chip" onClick={() => take(o.id)}>Discard</button></div>}
  </div>;
}

/** The picture he sent, from this phone, while it is on its way. */
function GoingFile({ f }: { f: BoxFile }) {
  const src = usePicture(f);
  return <span className="room-file">{src ? <img src={src} alt={f.name} /> : f.name}</span>;
}

/** Nobody connected yet: what this side is for, and the one step that starts it. */
function NoAgents({ onConnect }: { onConnect: () => void }) {
  return (
    <div className="empty-state">
      <div className="empty-title">{ROOM_WORDS.none}</div>
      <div className="empty-sub">{ROOM_WORDS.noneSub}</div>
      <button type="button" className="btn btn-primary" onClick={onConnect}>{ROOM_WORDS.connect}</button>
    </div>
  );
}
