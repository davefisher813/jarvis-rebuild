import { useCallback, useEffect, useMemo, useState } from "react";
import { useBrainDocs, useCategories, useOptionalBrainMemory, useOptionalStrands, useProfile, useRules, useSettings, useUserId } from "../data/NotesProvider";
import { KIND_NAME, pullMemory, quietUntil, readMemory, resumed, writeMemory, type SuggestKind } from "../suggest/behaviour";
import { shortDate } from "../shared/dateFormat";
import LargeTitleNav from "../shared/LargeTitleNav";
import RowActionSheet from "../shared/RowActionSheet";
import SwipeDelete from "../shared/SwipeDelete";
import { FormSheet, Group, TextRow } from "../shared/FormSheet";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";
import { Lightbulb } from "../shared/icons";
import { haptics } from "../shared/haptics";
import type { LineIcon } from "../shared/lineIcons";
import { fixLearned, forgetAll, forgetLearned, readLearned, wordsOf, type LearnedStores, type LearnedThing } from "../brain/learned";
import { setKeepLearning } from "../ai/levelStore";
import { todayISO } from "../tasks/grouping";
import ClearMemorySheet from "./ClearMemorySheet";
import { AlsoHere, Card, DangerRow, Foot, Head, Row, Switch } from "./kit";

// WHAT IT REMEMBERS (Settings B, Dave 25 December 2026: "Build B"). It was What HAiGEN Learned, which held only the rules it earned from his
// corrections; the facts, what he filed and his habits each lived on a page of their own, and nothing in the app could stop the learning.
// Everything it learned is one list here, each line says where it came from, and starting over asks first, with the list in front of him.
const FIRST = 3;

export default function WhatItRemembersPage({ onBack, also, back: backTo = "Settings" }: { onBack: () => void; back?: string; also?: { label: string; icon: LineIcon; onOpen: () => void }[] }) {
  const rules = useRules(), strands = useOptionalStrands(), memory = useOptionalBrainMemory(), docs = useBrainDocs(), cats = useCategories(), profile = useProfile();
  const stores = useMemo<LearnedStores>(() => ({ rules, strands, memory, docs }), [rules, strands, memory, docs]);
  const [things, setThings] = useState<LearnedThing[] | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    try {
      const names = new Map((await cats.list()).map((c) => [c.id, c.data.name]));
      setThings(await readLearned(stores, (v) => names.get(v) ?? v));
      setFailed(false);
    } catch { setFailed(true); }
  }, [stores, cats]);
  useEffect(() => { void reload(); }, [reload]);

  const [learning, setLearning] = useState(true);
  useEffect(() => { void profile.get().then((p) => setLearning(p?.learning !== false), () => {}); }, [profile]);
  const toggle = async () => {
    haptics.selection();
    const next = !learning;
    setLearning(next); setKeepLearning(next);
    if (!(await attemptWrite(() => profile.save({ learning: next })))) { setLearning(!next); setKeepLearning(!next); }
  };

  // A kind of suggestion he stopped is his to turn back on, here, behind the same door (suggest/behaviour.ts).
  const owner = useUserId() ?? "local", settings = useSettings();
  const [stoppedKinds, setStoppedKinds] = useState<SuggestKind[]>(() => readMemory(owner).stopped);
  // A KIND HE WAVED OFF IS RESTING, AND SAYS UNTIL WHEN (suggest/gate.ts): it went quieter by his Dismiss, and it is his to turn back up.
  const quietNow = useCallback(() => { const m = readMemory(owner), day = todayISO();
    return (Object.keys(KIND_NAME) as SuggestKind[]).flatMap((k) => { const until = m.stopped.includes(k) ? null : quietUntil(m, k, day); return until ? [{ kind: k, until }] : []; }); }, [owner]);
  const [quietKinds, setQuietKinds] = useState(quietNow);
  // What he answered on his other device is taken before this page says anything of it.
  useEffect(() => { let on = true; void pullMemory(owner, settings).then(() => { if (on) { setStoppedKinds(readMemory(owner).stopped); setQuietKinds(quietNow()); } }, () => {}); return () => { on = false; }; }, [owner, settings, quietNow]);
  const suggestAgain = (kind: SuggestKind, usual = false) => {
    const next = resumed(readMemory(owner), kind);
    writeMemory(owner, next, settings); setStoppedKinds(next.stopped); setQuietKinds(quietNow());
    showToast({ message: `${usual ? "Suggesting as Usual" : "Suggesting Again"} \u00b7 ${KIND_NAME[kind]}` });
  };

  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<LearnedThing | null>(null);
  const [fixing, setFixing] = useState<{ t: LearnedThing; words: string } | null>(null);
  const [clearing, setClearing] = useState(false);
  const [busy, setBusy] = useState(false);

  const back = (undo: () => Promise<void>) => void (async () => { await attemptWrite(undo); await reload(); })();
  const forget = async (t: LearnedThing) => {
    if (busy) return;
    setBusy(true);
    let undo: (() => Promise<void>) | null = null;
    const ok = await attemptWrite(async () => { undo = await forgetLearned(stores, t); });
    setBusy(false);
    await reload();
    if (ok && undo) showToast({ message: "Forgotten", actionLabel: "Undo", onAction: () => back(undo!) });
  };
  const keep = async (t: LearnedThing) => {
    if (t.kind !== "rule" || !(await attemptWrite(() => rules.renew(t.row)))) return;
    await reload();
    showToast({ message: "Kept for 90 More Days" });
  };
  // A LABEL HE FIXED IS HIS TO CHANGE (W8, 1 January 2027: a correction is "remembered as his standing rule, shown and editable"). A rule about
  // where a name goes can be pointed at another area here, with Undo. Its name and where it applies never move.
  const [moving, setMoving] = useState<{ t: Extract<LearnedThing, { kind: "rule" }>; areas: { id: string; name: string }[] } | null>(null);
  const movable = (t: LearnedThing): t is Extract<LearnedThing, { kind: "rule" }> => t.kind === "rule" && t.row.data.scope === "capture.category";
  const askWhere = async (t: Extract<LearnedThing, { kind: "rule" }>) => {
    try { setMoving({ t, areas: (await cats.list()).filter((c) => c.id !== t.row.data.to).map((c) => ({ id: c.id, name: c.data.name })) }); } catch { setFailed(true); }
  };
  const moveTo = async (t: Extract<LearnedThing, { kind: "rule" }>, to: string) => {
    const was = t.row.data.to;
    if (!(await attemptWrite(() => rules.change(t.row, to)))) return;
    await reload();
    showToast({ message: "Changed", actionLabel: "Undo", onAction: () => back(() => rules.change(t.row, was)) });
  };
  const saveFix = async () => {
    if (!fixing || !fixing.words.trim()) return;
    if (!(await attemptWrite(() => fixLearned(stores, fixing.t, fixing.words, todayISO())))) return;
    setFixing(null);
    await reload();
    showToast({ message: "Fixed" });
  };
  const doForgetAll = async (kept: Set<string>) => {
    if (busy || !things) return;
    setBusy(true);
    let done: Awaited<ReturnType<typeof forgetAll>> | null = null;
    await attemptWrite(async () => { done = await forgetAll(stores, things, kept); });
    setBusy(false); setClearing(false);
    await reload();
    if (!done) return;
    const { left, back: undo } = done as Awaited<ReturnType<typeof forgetAll>>;
    if (left) showToast({ error: true, message: `${left} Would Not Go · Forget Everything Again to Finish`, actionLabel: "Undo", onAction: () => back(undo) });
    else showToast({ message: kept.size ? `Forgotten · ${kept.size} Kept` : "Forgotten", actionLabel: "Undo", onAction: () => back(undo) });
  };

  const rowOf = (t: LearnedThing) => (
    <SwipeDelete key={t.kind + t.id} label={t.text} enabled={!busy} onDelete={() => void forget(t)}>
      <Row icon="idea" label={t.text} meta={t.from} onClick={() => setOpen(t)} chev />
    </SwipeDelete>
  );
  const due = (things ?? []).filter((t) => t.due), live = (things ?? []).filter((t) => !t.due);
  const shown = all ? live : live.slice(0, FIRST);
  return (
    <div className="screen ruled">
      <LargeTitleNav title="What It Remembers" lead="What HAiGEN learned about you, and where from." back={backTo} onBack={onBack} />
      <Head label="Learning" />
      <Card><Switch icon="brain" label="Keep Learning" meta="Off Keeps What It Has and Adds Nothing" on={learning} onToggle={() => void toggle()} ariaLabel="Keep Learning" /></Card>
      {/* A rule ninety days old waits for his word and answers nothing until he gives it (M3). */}
      {due.length > 0 && <>
        <Head label="Keep or Forget" count={due.length} />
        <Card>{due.map(rowOf)}</Card>
        <Foot>Learned 90 days ago or more, and not used until you keep it</Foot>
      </>}
      {things && (live.length > 0 || due.length === 0) && <Head label="What It Learned" count={live.length || undefined} />}
      {live.length > 0 && <>
        <Card>
          {shown.map(rowOf)}
          {live.length > FIRST && <Row icon="history" label={all ? "Show Fewer" : `See All ${live.length}`} onClick={() => setAll(!all)} chev={!all} />}
        </Card>
        <Foot>Tap One to Fix It or Forget It</Foot>
      </>}
      {things && live.length === 0 && due.length === 0 && (
        <div className="empty-state empty-compact">
          <div className="empty-icon cat-fg-yellow"><Lightbulb className="ic" /></div>
          <div className="empty-title">Nothing Learned Yet</div>
          <div className="empty-sub">It Learns When You Correct It or Tell It Something</div>
        </div>
      )}
      {failed && <Card><Row icon="warning" label="Could Not Read What It Learned" meta="Tap to Try Again" onClick={() => void reload()} chev /></Card>}
      {stoppedKinds.length > 0 && <>
        <Head label="Suggestions You Stopped" />
        <Card>{stoppedKinds.map((k) => <Row key={k} icon="off" label={KIND_NAME[k]} meta="Tap to Suggest Again" onClick={() => suggestAgain(k)} />)}</Card>
      </>}
      {quietKinds.length > 0 && <>
        <Head label="Suggestions You Dismissed" />
        <Card>{quietKinds.map((q) => <Row key={q.kind} icon="quiet" label={KIND_NAME[q.kind]} meta={`Quiet Until ${shortDate(q.until)}`} onClick={() => suggestAgain(q.kind, true)} />)}</Card>
        <Foot>Tap One to Hear It as Usual</Foot>
      </>}
      {(live.length > 0 || due.length > 0) && <>
        <Head label="Start Over" />
        <Card><DangerRow icon="trash" label="Forget Everything It Learned" onClick={() => setClearing(true)} /></Card>
      </>}
      <AlsoHere rows={also} />
      <div className="screen-foot" />
      {open && <RowActionSheet title={open.text} onCancel={() => setOpen(null)} actions={[
        ...(open.due ? [{ label: "Keep It", onPick: () => { const t = open; setOpen(null); void keep(t); } }] : []),
        ...(wordsOf(open) !== null ? [{ label: "Fix It", onPick: () => { const t = open; setOpen(null); setFixing({ t, words: wordsOf(t)! }); } }] : []),
        ...(movable(open) ? [{ label: "Change Where It Goes", onPick: () => { const t = open; setOpen(null); if (movable(t)) void askWhere(t); } }] : []),
        { label: "Forget It", destructive: true, onPick: () => { const t = open; setOpen(null); void forget(t); } },
      ]} />}
      {moving && <RowActionSheet title="Where Should It Go?" onCancel={() => setMoving(null)}
        actions={moving.areas.map((a) => ({ label: a.name, onPick: () => { const t = moving.t; setMoving(null); void moveTo(t, a.id); } }))} />}
      {fixing && <FormSheet title="Fix It" onCancel={() => setFixing(null)} onSave={() => void saveFix()} saveDisabled={!fixing.words.trim() || fixing.words.trim() === wordsOf(fixing.t)}>
        <Group label={fixing.t.kind === "rule" ? "How It Is Spelled" : "What It Should Remember"}><TextRow value={fixing.words} onChange={(words) => setFixing({ ...fixing, words })} ariaLabel={fixing.t.kind === "rule" ? "How it is spelled" : "What it should remember"} autoFocus /></Group>
      </FormSheet>}
      {clearing && things && <ClearMemorySheet title="Forget It All?" verb="Forget" rows={things.map((t) => ({ id: t.id, data: { text: t.text } }))}
        note="Only what it learned about you goes, and your tasks, notes, people and mail stay"
        onCancel={() => setClearing(false)} onConfirm={(kept) => void doForgetAll(kept)} />}
    </div>
  );
}
