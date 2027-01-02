import { useEffect, useState, type ReactNode } from "react";
import type { ItemData } from "@core";
import RowActionSheet, { type RowAction } from "../shared/RowActionSheet";
import { FieldRow, FormSheet, Group, Note, TextRow } from "../shared/FormSheet";
import { DateChipsRow } from "../shared/DateChips";
import {
  Bell, BellRing, Brain, Calendar, CalendarPlus, Clock, Copy, CornerUpLeft, Forward, Languages, ListTodo, MoreHorizontal, PenLine, Pin, RotateCcw, Search, Share,
  Star, StickyNote, TextSelect, Trash2, Type, Volume2,
} from "../shared/icons";
import { showToast } from "../shared/toast";
import { clock12 } from "../shared/clock";
import { weekdayShortDate } from "../shared/dateFormat";
import { copyText, shareText } from "../shared/shareText";
import { saveFile } from "../shared/saveFile";
import { canSpeak, speak, stopSpeaking } from "../messages/readAloud";
import { useOptionalChat, useOptionalNotes, useOptionalSchedule, useOptionalTasks, useOptionalTrash, useStore, useUserId } from "../data/NotesProvider";
import { heldText, savedToastText } from "../shared/saved";
import { flagOn } from "../substrate/flags";
import { withoutTrash } from "../data/trash";
import { useAI } from "../ai/useAI";
import { todayISO } from "../tasks/grouping";
import { inMinutes, morningTime, readQuick } from "../tasks/quickReminder";
import { clashWords, homeZone, trueClashes } from "../schedule/reality";
import { lateWords } from "../box/keep";
import type { ChatMessage, ChatThread } from "./ChatService";
import { ENTITY_CHAT, quoteOf } from "./types";
import { chatFailure } from "./failureWords";
import { SEND_ONCE, sendThisOnce } from "../ai/sendOnce";
import { anyPrivateArea } from "../categories/privateAreas";
import { replyTo } from "./replyTo";
import { lookOf, messagePicture } from "./messagePicture";
import { openChatTool } from "./chatTools";

// EVERYTHING HE CAN DO WITH ONE MESSAGE (Dave, 26 December 2026, through Alfred: "he wants edit options on messages, and all options like
// that, every user friendly feature everyone wishes they had at all times"). One menu, the app's own (shared/RowActionSheet), behind the
// press and the button the message already had. What he reaches for most is on the first sheet; the rest is one tap further, under More.
//
// WHAT EACH ONE IS, AND WHAT IT IS NOT:
//   - Edit changes HIS words where they stand and says so ("Edited"). It asks nothing again: Edit and Resend is still the way to ask again.
//   - Delete asks once, by M050 ("Confirm > Move to trash > Restore available"), then the message waits in the Trash for thirty days, with
//     Undo on the spot. A change the message made keeps its bare receipt, as a deleted chat's does.
//   - A task, a note, a reminder or an event made from a message is made by HIS tap, through the service every other screen uses, with a
//     receipt and Undo. An event is never made without a day and a time: its sheet asks for both, and says so when the time is taken.
//   - Forward copies the words into another of his conversations, or into the Room's box as a draft he sends himself. Nothing here sends
//     anything to anyone; a person is reached through the phone's own share sheet.
//   - Translate asks the AI for the words in another language and shows them. It saves nothing and changes nothing; with the AI off it says so.
//   - A star, a pin and a reaction are his own marks on his own conversation. They are never sent to the model.
//   - In the Room the same menu stands, and the Room says how each is done there (hub/roomLine.tsx): an edit is a correction posted in
//     reply, a delete is a taking back, his marks are kept on the phone, and an assistant can be made quiet. Never a second menu.
// Outside the app's providers (a component test, the bench) the services are absent and the actions that need them are not offered.

export const REACTIONS = ["👍", "❤️", "😂", "🎉", "✅", "👀"] as const;
const LANGUAGES = ["Spanish", "English", "French", "Portuguese", "German", "Italian", "Chinese", "Japanese", "Korean", "Arabic"] as const;
const LANG_KEY = "jarvis.translate.to.v1";
const lastLanguage = (): string => { try { return localStorage.getItem(LANG_KEY) ?? "Spanish"; } catch { return "Spanish"; } };

/** What a record made from a message is called: its first line, short enough to be a name. */
export const nameFrom = (text: string): string => { const one = text.trim().split("\n")[0]!.trim().replace(/^[#>*\-\s]+/, ""); return one.length > 140 ? one.slice(0, 137).trimEnd() + "…" : one; };
const failed = (message: string) => showToast({ error: true, message });
const when = (day: string, time: string) => `${weekdayShortDate(day)}, ${clock12(new Date(`${day}T${time}:00`))}`;

/** A message in the Room. The Room's record is the server's and is append-only, so the Room says how each thing is done there: a reply is
 *  a quote put into the Room's own box, which he sends himself; his marks are kept on the phone; an edit and a delete of his own message
 *  are posted as a correction and a cancellation (hub/roomLine.tsx). What the Room does not hand in is not offered. */
export interface RoomMenu {
  reply: () => void;
  /** The menu has just opened: the moment to read what one of its lines needs from the server. */
  opened?: (() => void) | undefined;
  mark?: ((fields: MarkOf) => void) | undefined;
  edit?: ((text: string) => void) | undefined;
  takeBack?: (() => void) | undefined;
  /** The assistant who said it, and his switch for its buzz. Only while the server is reading that switch. */
  quiet?: { on: boolean; set: (on: boolean) => void } | null | undefined;
  words?: { editNote: string; backAsk: string; backAct: string } | undefined;
}
/** His marks on one message. A key given with nothing takes the mark off. */
export type MarkOf = { star?: string | undefined; pin?: string | undefined; react?: string[] | undefined };
type Step = null | "more" | "edit" | "select" | "remind" | "event" | "forward" | "translate" | "delete";

export function useMessageMenu(m: ChatMessage, d: {
  /** The line of this message on the page: its colours and type are the picture's. */
  el: () => Element | null;
  onEdit?: ((m: ChatMessage) => void) | undefined;
  onAgain?: (() => void) | null | undefined;
  onFile?: ((m: ChatMessage) => void) | undefined;
  /** A message in the Room: how each thing is done there. */
  room?: RoomMenu | undefined;
}): { open: () => void; copy: () => void; sheets: ReactNode } {
  const chat = useOptionalChat(), tasks = useOptionalTasks(), notes = useOptionalNotes(), schedule = useOptionalSchedule(), trash = useOptionalTrash();
  // "Added" and "Saved" are said only of what the server has (shared/saved.ts): held on the phone, the toast says Will Sync.
  const store = useStore();
  const held = () => flagOn("trust_v1") && (store?.pending() ?? false);
  const owner = useUserId();
  /** The conversation's own store, for marks on its own messages: never for a Room message. */
  const own = d.room ? null : chat;
  const [menu, setMenu] = useState(false);
  const [step, setStep] = useState<Step>(null);
  const mine = m.data.role === "user";
  const what = mine ? "Your Message" : m.data.provenance?.kind === "team" ? `${m.data.provenance.who ?? "An Assistant"}'s Message` : "HAiGEN Message";
  const title = what + (Number.isFinite(Date.parse(m.data.ts)) ? ", " + clock12(m.data.ts) : "");
  const text = m.data.text;
  const thread = m.data.chat ?? null;
  const close = () => setStep(null);

  /** The records this message was made from, as they stand now. */
  const behind = async (): Promise<readonly object[]> => {
    const p = m.data.provenance, ids = [...new Set([...(p?.refs ?? []), ...(p?.shown ?? []), ...(p?.card?.rows ?? [])].map((r) => r.id))];
    return !store || !owner || !anyPrivateArea() ? [] : (await Promise.all(ids.map((id) => store.read(owner, id).catch(() => null)))).flatMap((x) => (x ? [x.data] : []));
  };
  const copy = () => { void copyText(text).then(() => showToast({ message: "Copied" }), () => failed("Couldn't copy that")); };
  /** His marks have somewhere to go: his own conversation's store, or the Room's on this phone. */
  const marks = d.room ? !!d.room.mark : !!own;
  const mark = (fields: MarkOf) => {
    if (d.room) { d.room.mark?.(fields); return; }
    void chat?.mark(m.id, fields).then((ok) => { if (!ok) failed("Couldn't Save · Try Again"); }, () => failed("Couldn't Save · Try Again"));
  };
  const react = (e: string) => { const had = m.data.react ?? []; mark({ react: had.includes(e) ? had.filter((x) => x !== e) : [...had, e] }); };

  const makeTask = async () => {
    if (!tasks) return;
    const id = await tasks.createTask(nameFrom(text)).catch(() => null);
    if (!id) { failed("Couldn't Add the Task · Try Again"); return; }
    showToast({ message: savedToastText("Task Added", heldText("Tasks"), held()), actionLabel: "Undo", onAction: () => void withoutTrash(() => tasks.deleteTask(id)).catch(() => failed("Couldn't Undo That")) });
  };
  const makeNote = async () => {
    if (!notes) return;
    const name = nameFrom(text).slice(0, 80);
    const id = await notes.createNote(name, "").catch(() => null);
    if (!id) { failed("Couldn't Save the Note · Try Again"); return; }
    if (text.trim() !== name) await notes.addBlock(id, { type: "text", text: text.trim() }).catch(() => null);
    showToast({ message: savedToastText("Note Saved", heldText("Notes"), held()), actionLabel: "Undo", onAction: () => void notes.deleteNote(id).catch(() => failed("Couldn't Undo That")) });
  };
  const remove = async () => {
    if (!chat || !trash) return;
    const was = await chat.remove(m.id).catch(() => null);
    if (!was) { failed("Couldn't Delete That · Try Again"); return; }
    await trash.keep({ id: m.id, entityType: ENTITY_CHAT, data: was.data as unknown as ItemData, deletedAt: new Date().toISOString() });
    showToast({ message: "Message Deleted", actionLabel: "Undo", onAction: () => void chat.putBack(was).then(() => trash.forget(m.id)).catch(() => failed("Couldn't Bring It Back · It Is in the Trash")) });
  };
  const shareWords = () => { void shareText(text).then((r) => { if (r === "copied") showToast({ message: "Copied" }); }, () => failed("Couldn't Share That")); };
  const sharePicture = async () => {
    const blob = await messagePicture(mine ? "You" : what.replace(/ Message$/, "").replace(/'s$/, ""), Number.isFinite(Date.parse(m.data.ts)) ? `${weekdayShortDate(m.data.ts.slice(0, 10))}, ${clock12(m.data.ts)}` : "", text, lookOf(d.el())).catch(() => null);
    if (!blob) { failed("Couldn't Make the Picture · Share It as Text"); return; }
    await saveFile(blob, "haigen-message.png", { title: "Message" }).catch(() => failed("Couldn't Share That"));
  };

  const first: RowAction[] = [
    { label: "Reply", icon: <CornerUpLeft className="ic" />, onPick: () => (d.room ? d.room.reply() : replyTo(thread, m)) },
    { label: "Copy", icon: <Copy className="ic" />, onPick: copy },
    ...(mine && (own || d.room?.edit) ? [{ label: "Edit", icon: <PenLine className="ic" />, onPick: () => setStep("edit") }] : []),
    ...(d.onAgain ? [{ label: "Try Again", icon: <RotateCcw className="ic" />, onPick: d.onAgain }] : []),
    ...(marks ? [{ label: m.data.star ? "Remove Star" : "Star", icon: <Star className="ic" />, onPick: () => mark({ star: m.data.star ? undefined : new Date().toISOString() }) }] : []),
    ...(tasks ? [{ label: "Remind Me", icon: <Bell className="ic" />, onPick: () => setStep("remind") }] : []),
    ...(tasks ? [{ label: "Make a Task", icon: <ListTodo className="ic" />, onPick: () => void makeTask() }] : []),
    // Log It stays where his hand knows it (29 September 2026); a task, a reminder, a note and an event are what it grew into.
    ...(d.onFile ? [{ label: "Log It", icon: <Brain className="ic" />, onPick: () => d.onFile!(m) }] : []),
    { label: "More", icon: <MoreHorizontal className="ic" />, onPick: () => setStep("more") },
  ];
  const more: RowAction[] = [
    { label: "Select Text", icon: <TextSelect className="ic" />, onPick: () => setStep("select") },
    ...(mine && d.onEdit ? [{ label: "Edit and Resend", icon: <Type className="ic" />, onPick: () => d.onEdit!(m) }] : []),
    ...(marks ? [{ label: m.data.pin ? "Unpin" : "Pin to Top", icon: <Pin className="ic" />, onPick: () => mark({ pin: m.data.pin ? undefined : new Date().toISOString() }) }] : []),
    ...(chat ? [{ label: "Forward", icon: <Forward className="ic" />, onPick: () => setStep("forward") }] : []),
    ...(canSpeak() ? [{ label: "Read Aloud", icon: <Volume2 className="ic" />, onPick: () => { stopSpeaking(); if (speak(text, () => {})) showToast({ message: "Reading Aloud", actionLabel: "Stop", onAction: stopSpeaking }); } }] : []),
    { label: "Translate", icon: <Languages className="ic" />, onPick: () => setStep("translate") },
    ...(notes ? [{ label: "Make a Note", icon: <StickyNote className="ic" />, onPick: () => void makeNote() }] : []),
    ...(schedule ? [{ label: "Make an Event", icon: <CalendarPlus className="ic" />, onPick: () => setStep("event") }] : []),
    { label: "Share as Text", icon: <Share className="ic" />, onPick: shareWords },
    { label: "Share as a Picture", icon: <Share className="ic" />, onPick: () => void sharePicture() },
    ...(d.room ? [] : [{ label: "Search This Conversation", icon: <Search className="ic" />, onPick: () => openChatTool("search") }]),
    ...(d.room?.quiet ? [d.room.quiet.on
      ? { label: "Let This Assistant Buzz", icon: <BellRing className="ic" />, onPick: () => d.room!.quiet!.set(false) }
      : { label: "Quiet This Assistant", icon: <Bell className="ic" />, onPick: () => d.room!.quiet!.set(true) }] : []),
    ...((own && trash) || (mine && d.room?.takeBack) ? [{ label: "Delete", icon: <Trash2 className="ic" />, destructive: true, onPick: () => setStep("delete") }] : []),
  ];

  const sheets = <>
    {menu && <RowActionSheet title={title} actions={first} onCancel={() => setMenu(false)}
      {...(marks ? { head: <div className="chat-react-row" role="group" aria-label="React">
        {REACTIONS.map((e) => <button type="button" key={e} className="chat-react-pick" aria-pressed={(m.data.react ?? []).includes(e)} aria-label={`React ${e}`}
          onClick={() => { setMenu(false); react(e); }}>{e}</button>)}
      </div> } : {})} />}
    {step === "more" && <RowActionSheet title={title} actions={more} onCancel={close} />}
    {step === "delete" && (d.room
      ? <RowActionSheet cancelFirst title={d.room.words?.backAsk ?? "Delete This Message?"} actions={[{ label: d.room.words?.backAct ?? "Delete Message", destructive: true, onPick: () => d.room!.takeBack?.() }]} onCancel={close} />
      : <RowActionSheet cancelFirst title="Delete This Message?" actions={[{ label: "Delete Message", destructive: true, onPick: () => void remove() }]} onCancel={close} />)}
    {step === "edit" && d.room?.edit && <EditSheet was={text} {...(d.room.words ? { note: d.room.words.editNote } : {})} onClose={close} onSave={async (next) => { close(); d.room!.edit!(next); }} />}
    {step === "edit" && !d.room && chat && <EditSheet was={text} onClose={close} onSave={async (next) => {
      const before = { text, ...(m.data.edited ? { edited: m.data.edited } : {}) };
      if (!(await chat.edit(m.id, next).catch(() => false))) { failed("Couldn't Save the Edit · Try Again"); return; }
      close();
      showToast({ message: "Message Edited", actionLabel: "Undo", onAction: () => void chat.edit(m.id, before.text, before).catch(() => failed("Couldn't Undo That")) });
    }} />}
    {step === "select" && <SelectSheet text={text} onClose={close} />}
    {step === "remind" && tasks && <RemindSheet about={nameFrom(text)} onClose={close} onSave={async (name, day, time) => {
      const id = await tasks.createReminder(name, { time, repeat: { kind: "once" }, startDate: day }).catch(() => null);
      if (!id) { failed("Couldn't Set the Reminder · Try Again"); return; }
      close();
      showToast({ message: `Reminder Set · ${when(day, time)}`, actionLabel: "Undo", onAction: () => void withoutTrash(() => tasks.deleteTask(id)).catch(() => failed("Couldn't Undo That")) });
    }} />}
    {step === "event" && schedule && <EventSheet text={text} onClose={close}
      clash={async (name, day, time) => {
        const all = await schedule.listEvents().catch(() => null);
        if (!all) return null;
        const hit = trueClashes(all, { title: name, date: day, start: time, category: "" }, { date: day, start: time }, homeZone())[0];
        return hit ? clashWords(hit) : null;
      }}
      onSave={async (name, day, time) => {
        const id = await schedule.createEvent(name, { date: day, start: time }).catch(() => null);
        if (!id) { failed("Couldn't Add the Event · Try Again"); return; }
        close();
        showToast({ message: savedToastText(`Event Added · ${when(day, time)}`, heldText("Schedule"), held()), actionLabel: "Undo", onAction: () => void withoutTrash(() => schedule.deleteEvent(id)).catch(() => failed("Couldn't Undo That")) });
      }} />}
    {step === "forward" && chat && <ForwardSheet from={d.room ? "room" : thread} threads={() => chat.threads()} onClose={close}
      toChat={async (to, name) => {
        try { await chat.in(to).appendSaved({ role: m.data.role, text, fwd: true, ...(m.data.provenance?.kind === "team" ? { provenance: { kind: "team", who: m.data.provenance.who } as ChatMessage["data"]["provenance"] } : {}) }); showToast({ message: `Forwarded to ${name}` }); }
        catch { failed("Couldn't Forward That · Try Again"); }
      }}
      {...(owner && !d.room ? { toRoom: () => { lateWords(`room:${owner}`, text); showToast({ message: "In the Room's Box · Send It When You're Ready" }); } } : {})}
      toPerson={shareWords} />}
    {step === "translate" && <TranslateSheet text={text} behind={behind} onClose={close} />}
  </>;
  return { open: () => { d.room?.opened?.(); setMenu(true); }, copy, sheets };
}

function EditSheet({ was, note, onSave, onClose }: { was: string; note?: string; onSave: (text: string) => Promise<void>; onClose: () => void }) {
  const [text, setText] = useState(was);
  // A dim Save still takes the tap (shared/SheetBar): what it would save is checked here.
  const same = !text.trim() || text.trim() === was.trim();
  return <FormSheet title="Edit Message" onCancel={onClose} onSave={() => (same ? undefined : onSave(text))} saveDisabled={same}>
    <Group><TextRow value={text} onChange={setText} ariaLabel="Your message" rows={5} autoFocus /></Group>
    {note ? <Note>{note}</Note> : <Note>Changes your words where they stand. To ask again, use Edit and Resend.</Note>}
  </FormSheet>;
}

/** Part of a message: the words stand in a sheet where the phone's own selection works, and what is selected is copied. */
function SelectSheet({ text, onClose }: { text: string; onClose: () => void }) {
  const [picked, setPicked] = useState("");
  useEffect(() => {
    const read = () => { const s = document.getSelection(); const node = s?.anchorNode; setPicked(s && !s.isCollapsed && node && node.parentElement?.closest(".chat-select-words") ? s.toString() : ""); };
    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, []);
  const take = (words: string) => { void copyText(words).then(() => { showToast({ message: "Copied" }); onClose(); }, () => failed("Couldn't copy that")); };
  return <RowActionSheet title="Select Text" onCancel={onClose}
    head={<div className="chat-select-words" tabIndex={0} aria-label="The message, to select from">{text}</div>}
    actions={[
      { label: "Copy Selection", icon: <TextSelect className="ic" />, disabled: !picked, onPick: () => take(picked) },
      { label: "Copy All", icon: <Copy className="ic" />, onPick: () => take(text) },
    ]} />;
}

function RemindSheet({ about, onSave, onClose }: { about: string; onSave: (name: string, day: string, time: string) => Promise<void>; onClose: () => void }) {
  const today = todayISO();
  const read = readQuick(about, today);
  const hour = inMinutes(Date.now(), 60);
  const [name, setName] = useState(about);
  const [day, setDay] = useState(read.day ?? hour.day);
  // A day in his words with no time ("on friday") is that day's morning, never the minute it happens to be now.
  const [time, setTime] = useState(read.time ?? (read.day ? morningTime() : hour.time));
  const [late, setLate] = useState(false);
  const pick = (d: string, t: string) => { setDay(d); setTime(t); setLate(false); };
  const tomorrow = inMinutes(Date.now(), 24 * 60).day;
  const evening = Date.parse(`${today}T18:00:00`) > Date.now();
  const save = () => {
    if (!name.trim() || !day || !time) return undefined;
    if (!(Date.parse(`${day}T${time}:00`) > Date.now())) { setLate(true); return undefined; }
    return onSave(name.trim(), day, time);
  };
  return <FormSheet title="Remind Me" onCancel={onClose} onSave={save} saveLabel="Set" saveDisabled={!name.trim() || !day || !time}>
    <Group><TextRow value={name} onChange={setName} ariaLabel="What to remind you of" rows={2} /></Group>
    <Group>
      <div className="chip-row chat-when-chips" role="group" aria-label="When">
        <button type="button" className="chip" aria-pressed={day === hour.day && time === hour.time} onClick={() => pick(hour.day, hour.time)}>In an Hour</button>
        {(evening || (day === today && time === "18:00")) && <button type="button" className="chip" aria-pressed={day === today && time === "18:00"} onClick={() => pick(today, "18:00")}>This Evening</button>}
        <button type="button" className="chip" aria-pressed={day === tomorrow && time === morningTime()} onClick={() => pick(tomorrow, morningTime())}>Tomorrow Morning</button>
      </div>
      <DateChipsRow tone="blue" glyph={<Calendar className="ic" />} label="Day" value={day} onChange={(v) => { setDay(v); setLate(false); }} ariaLabel="Remind me on" dateLabel="Day" min={today} />
      <FieldRow tone="blue" glyph={<Clock className="ic" />} label="Time" type="time" value={time} onChange={(v) => { setTime(v); setLate(false); }} ariaLabel="Remind me at" error={late} {...(late ? { why: "Pick a Time Still Ahead" } : {})} />
    </Group>
  </FormSheet>;
}

function EventSheet({ text, clash, onSave, onClose }: { text: string; clash: (name: string, day: string, time: string) => Promise<string | null>; onSave: (name: string, day: string, time: string) => Promise<void>; onClose: () => void }) {
  const today = todayISO();
  const read = readQuick(nameFrom(text), today);
  const [name, setName] = useState(read.title || nameFrom(text));
  const [day, setDay] = useState(read.day ?? "");
  const [time, setTime] = useState(read.time ?? "");
  // The time is taken: said once, and the second tap is his answer.
  const [taken, setTaken] = useState<string | null>(null);
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setTaken(null); };
  const save = async () => {
    if (!name.trim() || !day || !time) return;
    if (taken === null) { const hit = await clash(name.trim(), day, time); if (hit) { setTaken(hit); return; } }
    await onSave(name.trim(), day, time);
  };
  return <FormSheet title="Make an Event" onCancel={onClose} onSave={save} saveLabel={taken ? "Save Anyway" : "Save"} saveDisabled={!name.trim() || !day || !time}>
    <Group><TextRow value={name} onChange={change(setName)} ariaLabel="Event name" rows={2} /></Group>
    <Group>
      <DateChipsRow tone="blue" glyph={<Calendar className="ic" />} label="Day" value={day} onChange={change(setDay)} ariaLabel="Event day" dateLabel="Day" />
      <FieldRow tone="blue" glyph={<Clock className="ic" />} label="Time" type="time" value={time} onChange={change(setTime)} ariaLabel="Event time" />
    </Group>
    {taken ? <Note>{taken}</Note> : (!day || !time) && <Note>An event needs a day and a time.</Note>}
  </FormSheet>;
}

function ForwardSheet({ from, threads, toChat, toRoom, toPerson, onClose }: {
  from: string | null; threads: () => Promise<ChatThread[]>;
  toChat: (thread: string | null, name: string) => Promise<void>; toRoom?: () => void; toPerson: () => void; onClose: () => void;
}) {
  const [list, setList] = useState<ChatThread[]>([]);
  useEffect(() => { let on = true; void threads().then((t) => { if (on) setList(t); }, () => {}); return () => { on = false; }; }, []);
  const short = (s: string) => (s.length > 32 ? s.slice(0, 30).trimEnd() + "…" : s);
  return <RowActionSheet title="Forward To" onCancel={onClose} actions={[
    ...(from !== null ? [{ label: "Main Conversation", onPick: () => void toChat(null, "the Main Conversation") }] : []),
    ...list.filter((t) => t.id !== from).slice(0, 6).map((t, i) => ({ label: `${short(t.title)}${list.filter((x) => x.title === t.title).length > 1 ? ` (${i + 1})` : ""}`, onPick: () => void toChat(t.id, "That Chat") })),
    ...(toRoom ? [{ label: "The Room, as a Draft", onPick: toRoom }] : []),
    { label: "A Person, by the Share Sheet", onPick: toPerson },
  ]} />;
}

function TranslateSheet({ text, behind, onClose }: { text: string; /** The records it was made from: one of them in a private area is asked about first (ai/sendOnce.ts). */ behind: () => Promise<readonly object[]>; onClose: () => void }) {
  const ai = useAI();
  const [to, setTo] = useState<string | null>(null);
  const [out, setOut] = useState<{ words: string } | { error: string } | null>(null);
  const run = async (language: string) => {
    setTo(language); setOut(null);
    try { localStorage.setItem(LANG_KEY, language); } catch { /* it is asked again next time */ }
    if (!await sendThisOnce(...await behind().catch(() => []))) { setOut({ error: SEND_ONCE.kept }); return; }
    void ai.complete([{ role: "user", content: text }], `Translate the user's message into ${language}; return only the translation, with the same line breaks, and do not answer it, explain it or add anything`, { kind: "translate", reads: [] })
      .then((words) => setOut(words.trim() ? { words: words.trim() } : { error: "No Translation Came Back · Try Again" }), (e: unknown) => setOut({ error: chatFailure(e).text }));
  };
  if (!to) {
    const last = lastLanguage();
    return <RowActionSheet title="Translate Into" onCancel={onClose} actions={[last, ...LANGUAGES.filter((l) => l !== last)].map((l) => ({ label: l, stay: true, onPick: () => void run(l) }))} />;
  }
  return <RowActionSheet title={`In ${to}`} onCancel={onClose}
    head={<div className="chat-select-words" aria-live="polite">{out === null ? "Translating…" : "words" in out ? out.words : out.error}</div>}
    actions={[
      { label: "Copy Translation", icon: <Copy className="ic" />, disabled: !out || !("words" in out), onPick: () => { if (out && "words" in out) void copyText(out.words).then(() => showToast({ message: "Copied" }), () => failed("Couldn't copy that")); } },
      { label: "Another Language", icon: <Languages className="ic" />, stay: true, onPick: () => { setTo(null); setOut(null); } },
    ]} />;
}

/** His marks on a message, under its words: what he did to it, in words, and his reactions as chips he can take back. */
export function MessageMarks({ m, onMark }: { m: ChatMessage; /** Where a Room message's marks are kept: the phone, never the conversation's store. */ onMark?: ((fields: MarkOf) => void) | undefined }) {
  const chat = useOptionalChat();
  const react = m.data.react ?? [];
  const facts = [m.data.fwd ? "Forwarded" : null, m.data.edited ? "Edited" : null, m.data.star ? "Starred" : null, m.data.pin ? "Pinned" : null].filter((x): x is string => !!x);
  if (!facts.length && !react.length) return null;
  return <div className="chat-marks">
    {facts.length > 0 && <span className="facts">{facts.map((f) => <span className="fact" key={f}>{f}</span>)}</span>}
    {react.map((e) => <button type="button" key={e} className="chip chat-reacted" aria-pressed aria-label={`Remove ${e}`}
      onClick={() => { const left = react.filter((x) => x !== e); if (onMark) onMark({ react: left }); else void chat?.mark(m.id, { react: left }); }}>{e}</button>)}
  </div>;
}

/** The message a line answers, over its words: one line of it, and a tap goes back to it. */
export function MessageQuote({ m, onOpen }: { m: ChatMessage; onOpen?: ((kind: string, id: string) => void) | undefined }) {
  const q = m.data.reply;
  if (!q) return null;
  const words = <><span className="chat-quote-who">{q.role === "user" ? "You" : "HAiGEN"}</span><span className="chat-quote-words">{quoteOf(q.text)}</span></>;
  return onOpen ? <button type="button" className="chat-quote" aria-label={`Replying to: ${q.text}`} onClick={() => onOpen("said", q.id)}>{words}</button> : <div className="chat-quote">{words}</div>;
}
