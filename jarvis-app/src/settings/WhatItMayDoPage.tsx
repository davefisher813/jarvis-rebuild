import { useCallback, useEffect, useReducer, useState } from "react";
import { useChat, useTasks, useUserId } from "../data/NotesProvider";
import LargeTitleNav from "../shared/LargeTitleNav";
import { ByFreedom, type FreedomRow } from "../core/picks";
import { POWER_ACTIONS, POWER_WORDS, usePower, type PowerAction } from "../chat/power";
import { InboxGrantSheet, TierSheet } from "../chat/powerSheets";
import { chatToolsOn, storeFor } from "../chat/tools/useChatTools";
import { doneWithoutAsking, undoRecord } from "../chat/record";
import type { ChatMessage } from "../chat/ChatService";
import RowActionSheet from "../shared/RowActionSheet";
import { lineCase } from "../shared/casing";
import { Card, Foot, Head, Row } from "./kit";

// WHAT HAIGEN MAY DO (Settings B, Dave 25 December 2026: "Build B"). His three tiers are the whole vocabulary, grouped the way he already
// picked (ByFreedom), and the floor is its own section with no switch: his approval ruling of 18 December. Every row is what the app does
// today. The drawing he picked from showed typed tasks as free; they are free only as his own ruling made them, plain inbox tasks under the
// grant he renews, so this page says that and not the drawing.
const HAIGEN = "HAiGEN";

export default function WhatItMayDoPage({ onBack, onTools, back = "Settings" }: { onBack: () => void; back?: string; /** The chat's own lookups and changes, on or off, each by name. */ onTools?: (() => void) | undefined }) {
  const power = usePower();
  const owner = useUserId();
  const store = owner && chatToolsOn() ? storeFor(owner) : null;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => store?.subscribe(redraw), [store]);
  const [own, setOwn] = useState<PowerAction | null>(null);
  const [grant, setGrant] = useState(false);
  const left = store && (store.limits.allows("create_task", store.limits.version) || store.limits.allows("update_task", store.limits.version)) ? store.limits.remaining : 0;

  const chat = useChat(), tasks = useTasks();
  const [done, setDone] = useState<ReturnType<typeof doneWithoutAsking>>([]);
  const [showing, setShowing] = useState(false);
  const [undoing, setUndoing] = useState<ChatMessage | null>(null);
  const reload = useCallback(async () => {
    try {
      const [said, kept] = await Promise.all([chat.list(), chat.receipts()]);
      setDone(doneWithoutAsking([...said, ...kept].sort((a, b) => a.data.ts.localeCompare(b.data.ts))));
    } catch { /* the count is a fact or absent, never a guess */ }
  }, [chat]);
  useEffect(() => { void reload(); }, [reload]);

  const rows: FreedomRow[] = [
    ...(store ? [{ key: "inbox", account: HAIGEN, action: "Add, Move or Finish Your Own Inbox Tasks" + (left ? ` · ${left} Left` : ""), freedom: left ? "free" as const : "ask" as const, onTap: () => setGrant(true) }] : []),
    ...POWER_ACTIONS.map((a): FreedomRow => ({ key: a, account: HAIGEN, action: POWER_WORDS[a], freedom: power.power[a], onTap: () => setOwn(a) })),
    ...["Any Other Task or Reminder", "Cancel an Event", "Anything It Had to Guess", "Anything You Pasted", "What an Assistant Proposes"].map((a): FreedomRow => ({ key: a, account: HAIGEN, action: a, freedom: "ask" })),
  ];
  const when = (ts: string) => new Date(ts).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return (
    <div className="screen ruled">
      <LargeTitleNav title="What HAiGEN May Do" lead="You decide how much it does without asking." back={back} onBack={onBack} />
      <div className="pad-x"><ByFreedom rows={rows} empty={{ free: "Nothing Yet · Everything Asks First", ask: "Nothing Here", never: "Nothing Is Blocked" }} /></div>
      <Head label="Always Asks" />
      <Card>
        <Row icon="lock" label="Delete Anything" />
        <Row icon="lock" label="Send a Message or an Email" />
        <Row icon="lock" label="Spend Money" />
        <Row icon="lock" label="Change These Settings" />
      </Card>
      <Foot>These Ask Every Time · No Setting Turns That Off</Foot>
      {done.length > 0 && <>
        <Head label="Done Without Asking" />
        <Card>
          <Row icon="receipt" label={`${done.length} ${done.length === 1 ? "Change" : "Changes"} in the Last 7 Days`} onClick={() => setShowing(!showing)} chev={!showing} />
          {showing && done.map((d) => <Row key={d.m.id} icon={d.undo ? "redo" : "check"} className="set-sub" label={lineCase(d.text)} meta={when(d.m.data.ts)} {...(d.undo ? { onClick: () => setUndoing(d.m), chev: true } : {})} />)}
        </Card>
      </>}
      {onTools && <>
        <Head label="In the Chat" />
        <Card><Row icon="key" label="Chat Tools" meta="What It May Look Up or Change, One by One" onClick={onTools} chev /></Card>
      </>}
      <div className="screen-foot" />
      {own && <TierSheet action={own} power={power.power} set={power.set} onClose={() => setOwn(null)} onDone={() => setOwn(null)} />}
      {grant && store && <InboxGrantSheet store={store} onClose={() => setGrant(false)} onDone={() => { setGrant(false); redraw(); }} />}
      {undoing && <RowActionSheet title="Undo This Change?" onCancel={() => setUndoing(null)} actions={[{ label: "Undo", onPick: () => { const m = undoing; setUndoing(null); void undoRecord(m, chat, tasks, () => true, reload); } }]} />}
    </div>
  );
}
