// THE ROOM (migration 0078, Dave's order of 18 December: "One chat room inside the app where Dave and the agents talk to each other").
// One thread, the chat's own bubbles: his on the right, each assistant's on the left with its name. He writes to everyone or to one
// assistant; an assistant reads the room when it checks in and writes back under its "Talk in the Room" tier. Nothing here acts on a
// record: a message is words, never a change (a change is an assistant's ask, which waits as his card).

import { useEffect, useRef, useState } from "react";
import PageHeader from "../shared/PageHeader";
import OptionsSheet from "../shared/OptionsSheet";
import { showToast } from "../shared/toast";
import { COMMAND_LINES } from "../substrate/commands/errors";
import HubFacts from "./HubFacts";
import { HUB_TITLE } from "./copy";
import { roomPost, type HubAgent, type RoomMessage, type RpcClient } from "./hubClient";
import { ROOM_WORDS, bubbleWho, byDay } from "./hubWords";
import { clock12 } from "../shared/clock";

const SEND = (
  <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
);

export default function RoomScreen({ client, room, agents, offline, onBack, onChanged }: {
  client: RpcClient;
  room: readonly RoomMessage[];
  agents: readonly HubAgent[];
  offline: boolean;
  onBack: () => void;
  onChanged: () => void | Promise<void>;
}) {
  const live = agents.filter((a) => a.status !== "revoked");
  const [draft, setDraft] = useState("");
  const [to, setTo] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const toAgent = live.find((a) => a.connection_id === to) ?? null;

  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [room.length]);

  const send = async () => {
    const body = draft.trim();
    if (!body || busy) return;
    if (offline) { showToast({ message: COMMAND_LINES.UNAVAILABLE }); return; }
    setBusy(true);
    const r = await roomPost(client, body, toAgent ? toAgent.connection_id : null);
    setBusy(false);
    if (!r.ok) { showToast({ message: COMMAND_LINES[r.code] }); return; }
    setDraft("");
    await onChanged();
  };

  const days = byDay(room);
  return (
    <div className="screen ruled chat-ruled hub-room">
      <PageHeader title={ROOM_WORDS.title} back={HUB_TITLE} onBack={onBack} />
      <div className="chat-thread">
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
        <button type="button" className="hub-room-to" aria-label={ROOM_WORDS.pickTo} onClick={() => setPicking(true)} disabled={live.length === 0}>
          {toAgent ? ROOM_WORDS.to(toAgent.display_name) : ROOM_WORDS.toEveryone}
        </button>
        <div className="hub-room-line">
          <input className="input" placeholder={ROOM_WORDS.placeholder} value={draft} maxLength={4000}
            onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void send(); }} />
          <button className="convo-send chat-send" aria-label="Send" onClick={() => void send()} disabled={busy || draft.trim() === ""}>{SEND}</button>
        </div>
      </div>
      {picking && <OptionsSheet title={ROOM_WORDS.pickTo} onClose={() => setPicking(false)} rows={[
        { key: "everyone", label: ROOM_WORDS.everyone, value: to === null ? "Chosen" : undefined, onClick: () => { setTo(null); setPicking(false); } },
        ...live.map((a) => ({ key: a.connection_id, label: a.display_name, value: to === a.connection_id ? "Chosen" : undefined, onClick: () => { setTo(a.connection_id); setPicking(false); } })),
      ]} />}
    </div>
  );
}
