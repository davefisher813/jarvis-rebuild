import { useCallback, useEffect, useReducer, useState } from "react";
import { useChat, useUserId } from "../data/NotesProvider";
import LargeTitleNav from "../shared/LargeTitleNav";
import { ByFreedom, type FreedomRow } from "../core/picks";
import { HIS_OWN_FREE, POWER_ACTIONS, POWER_WORDS, usePower, WHOSE, type PowerAction } from "../chat/power";
import { InboxGrantSheet, TierSheet } from "../chat/powerSheets";
import { chatToolsOn, storeFor } from "../chat/tools/useChatTools";
import { doneWithoutAsking } from "../chat/record";
import { useUndo } from "../chat/useUndo";
import type { ChatMessage } from "../chat/ChatService";
import RowActionSheet from "../shared/RowActionSheet";
import { lineCase } from "../shared/casing";
import { Card, Foot, Head, Row } from "./kit";

// WHAT HAIGEN MAY DO (Settings B, Dave 25 December 2026: "Build B"). His three tiers are the whole vocabulary, grouped the way he already
// picked (ByFreedom), and the floor is its own section with no switch: his approval ruling of 18 December. Every row is what the app does
// today, told apart by whose idea it was. His own words save at once, as the drawing he picked from had it (his order of 26 December 2026: "his own
// words save tasks, notes, reminders, paid expenses and Waiting items at once"); his 18 December grant is for what HAiGEN thinks of by itself.
const ALWAYS = "Whoever said it";

export default function WhatItMayDoPage({ onBack, onTools, back = "Settings" }: { onBack: () => void; back?: string; /** The chat's own lookups and changes, on or off, each by name. */ onTools?: (() => void) | undefined }) {
  const power = usePower();
  const owner = useUserId();
  const store = owner && chatToolsOn() ? storeFor(owner) : null;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => store?.subscribe(redraw), [store]);
  const [own, setOwn] = useState<PowerAction | null>(null);
  const [grant, setGrant] = useState(false);
  const left = store && (store.limits.allows("create_task", store.limits.version) || store.limits.allows("update_task", store.limits.version)) ? store.limits.remaining : 0;

  const chat = useChat();
  const [done, setDone] = useState<ReturnType<typeof doneWithoutAsking>>([]);
  const [showing, setShowing] = useState(false);
  const [undoing, setUndoing] = useState<ChatMessage | null>(null);
  const reload = useCallback(async () => {
    try {
      const [said, kept] = await Promise.all([chat.list(), chat.receipts()]);
      setDone(doneWithoutAsking([...said, ...kept].sort((a, b) => a.data.ts.localeCompare(b.data.ts))));
    } catch { /* the count is a fact or absent, never a guess */ }
  }, [chat]);
  // Kept up while it stands open: undone in the conversation, here or on another device, it is not counted here any more.
  useEffect(() => { void reload(); return chat.subscribe(() => void reload()); }, [reload, chat]);
  const undo = useUndo(useCallback(() => true, []), reload);

  const rows: FreedomRow[] = [
    { key: "own", account: WHOSE.his, action: HIS_OWN_FREE, freedom: "free" },
    ...POWER_ACTIONS.map((a): FreedomRow => ({ key: a, account: WHOSE.his, action: POWER_WORDS[a], freedom: power.power[a], onTap: () => setOwn(a) })),
    ...(store ? [{ key: "inbox", account: WHOSE.its, action: "Add, Move or Finish Your Own Inbox Tasks" + (left ? ` · ${left} Left` : ""), freedom: left ? "free" as const : "ask" as const, onTap: () => setGrant(true) }] : []),
    { key: "its-rest", account: WHOSE.its, action: "Anything Else It Would Add or Change", freedom: "ask" },
    ...["Cancel an Event", "Add or Change a Bill", "Anything You Pasted", "What an Assistant Proposes"].map((a): FreedomRow => ({ key: a, account: ALWAYS, action: a, freedom: "ask" })),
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
      {undoing && <RowActionSheet title="Undo This Change?" onCancel={() => setUndoing(null)} actions={[{ label: "Undo", onPick: () => { const m = undoing; setUndoing(null); void undo(m); } }]} />}
    </div>
  );
}
