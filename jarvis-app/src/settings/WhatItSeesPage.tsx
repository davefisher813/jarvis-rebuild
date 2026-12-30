import { useEffect, useState } from "react";
import { useCategories, useProfile } from "../data/NotesProvider";
import { supabase } from "../auth/supabaseClient";
import type { RpcClient } from "../substrate/agentClient";
import { intakeDigest, type DayGrant } from "../intake/ownerSide";
import { READ_FIELD, SEE_KEYS, mayRead, readsOf, type AIReads, type SeeKey } from "../ai/aiGate";
import { getAIReads, setAIReads } from "../ai/levelStore";
import LargeTitleNav from "../shared/LargeTitleNav";
import type { LineIcon } from "../shared/lineIcons";
import { haptics } from "../shared/haptics";
import { attemptWrite } from "../shared/guard";
import { Card, Foot, Head, Row, Switch } from "./kit";

// WHAT IT SEES (Settings B, Dave 25 December 2026: "Build B"). Seeing is separate from doing. Each switch stops the reading itself: a call
// about a closed kind is refused on the phone and again at the server (ai/aiGate, api/ai), and everything gathered around a call leaves that
// kind out (ai/whatItSees). It applies to the very next thing he asks, on every phone.
const SEE_WORDS: Record<SeeKey, { label: string; icon: LineIcon }> = {
  tasks: { label: "Tasks and Reminders", icon: "task" }, schedule: { label: "Your Schedule", icon: "calendar" }, notes: { label: "Notes", icon: "file" },
  email: { label: "Your Email", icon: "mail" }, money: { label: "Money", icon: "money" }, health: { label: "Health", icon: "water" },
};

export default function WhatItSeesPage({ onBack, onAreas, onAssistants, back = "Settings", client = supabase as unknown as RpcClient | null }: {
  back?: string;
  onBack: () => void; onAreas: () => void; onAssistants?: (() => void) | undefined; client?: RpcClient | null;
}) {
  const profile = useProfile(), cats = useCategories();
  const [reads, setReads] = useState<AIReads>(() => getAIReads());
  useEffect(() => { void profile.get().then((p) => { if (p) setReads(readsOf(p)); }, () => {}); }, [profile]);
  const flip = async (k: SeeKey) => {
    haptics.selection();
    const prev = reads;
    const next = { ...prev, [k]: !mayRead(prev, k) };
    // The session first, so nothing he asks in the next second can still read it. A save that does not land puts both back and says so.
    setReads(next); setAIReads(next);
    if (!(await attemptWrite(() => profile.save({ [READ_FIELD[k]]: next[k], ...(next[k] ? {} : { aiReadsAt: new Date().toISOString() }) })))) { setReads(prev); setAIReads(prev); }
  };

  const [closed, setClosed] = useState<number | null>(null);
  useEffect(() => { void cats.list().then((l) => setClosed(l.filter((c) => c.data.private === true).length), () => {}); }, [cats]);
  const [grants, setGrants] = useState<DayGrant[]>([]);
  useEffect(() => {
    if (!client) return;
    let on = true;
    void intakeDigest(client).then((r) => { if (on && r.ok) setGrants(r.value.grants); }, () => { /* no list is drawn, never a guess */ });
    return () => { on = false; };
  }, [client]);

  return (
    <div className="screen ruled">
      <LargeTitleNav title="What It Sees" lead="What the AI and your assistants may read." back={back} onBack={onBack} />
      <Head label="HAiGEN's Own AI May Read" />
      <Card>
        {SEE_KEYS.map((k) => <Switch key={k} icon={SEE_WORDS[k].icon} label={SEE_WORDS[k].label} on={mayRead(reads, k)} onToggle={() => void flip(k)} ariaLabel={SEE_WORDS[k].label} />)}
      </Card>
      <Foot>What you type or attach for it still goes, and it always knows your name, your areas, your people, your goals and what it remembers</Foot>
      {grants.length > 0 && <>
        <Head label="Your Assistants" />
        <Card>
          {grants.map((g) => <Row key={g.connection} icon="everyone" label={g.name} value={g.day === "free" ? "Sees Your Day" : "Not Your Day"} {...(onAssistants ? { onClick: onAssistants, chev: true } : {})} />)}
        </Card>
      </>}
      <Head label="Never Leaves" />
      <Card>
        <Row icon="lock" label="Private Areas" value={closed === null ? undefined : closed === 0 ? "None Yet" : String(closed)} onClick={onAreas} chev />
        <Row icon="lock" label="Workout Notes" />
        <Row icon="lock" label="Keys and Passwords" />
      </Card>
      <Foot>No Switch Opens These to the AI or an Assistant</Foot>
      <div className="screen-foot" />
    </div>
  );
}
