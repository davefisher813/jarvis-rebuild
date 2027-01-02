import { forwardRef, memo, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { Mic, X as XClose } from "../shared/icons";
import OptionsSheet from "../shared/OptionsSheet";
import { endCapture, noteCapture } from "./capturing";
import { joinSpoken, spokenInto, useDictation } from "../shared/useDictation";
import { useSpellings } from "../rules/useSpellings";
import { useOptionalSession } from "../auth/AuthProvider";
import { offerMicReady } from "../speech/micOffer";
import { overTryAgain } from "../substrate/commands/errors";
import { cleanPaste, plainBreaks } from "../chat/pastedWords";
import { stopSpeaking } from "../messages/readAloud";
import BoxNote, { VoiceLine, type Note } from "./BoxNote";
import { MAX_PICKED } from "./picture";
import { ALLOWED_UPLOAD_TYPES, UPLOAD_TOO_BIG_MESSAGE, MAX_UPLOAD_BYTES } from "../shared/fileStorage";
import { usePicture } from "./usePicture";
import { BoxStorageError, dropFile, hearBox, keepBox, keepFile, lateWords, readBox, sameAgain, type BoxDraft, type BoxFile, type CameBack } from "./keep";

// THE CHAT BOX, ONE FOR BOTH CONVERSATIONS (Dave, 23 December 2026: "I want this chat box full audited and improved to the max. It should have all of the
// specs that muse has."). What he can count on, held by box/*.test.tsx and laws/chatBox.test.ts:
//  - Send is live whenever something is in the box. What happens to it after the tap is the conversation's work, never the box's.
//  - A key redraws this box and nothing else: the words live here, not in the conversation.
//  - It grows with the words by layout alone (a copy of the words in the same grid cell), so nothing is measured and nothing above it is pushed and put back.
//  - Everything in it is on the phone as it is typed (box/keep.ts).

export interface Sent { text: string; files: BoxFile[]; /** The pasted (or kept) words among them, if any. */ pasted: string | null;
  /** It is a send that came back, sent again exactly as it was. */ again?: CameBack | null;
  /** The words as his phone wrote them down, when he talked: a name he put right since is how he spells it (chat/lesson.ts). */ heard?: string | null }
export interface ChatBoxHandle {
  /** Everything in it. */
  draft: () => BoxDraft;
  /** Empty box: the words go in. Words there already: they stand, and these are not lost (false). */
  give: (d: Partial<BoxDraft>, force?: boolean) => boolean;
  focus: () => void;
}
const MIC_KEY = "jarvis.mic.explained.v1";
/** How long after a send the mic, standing where the arrow was, does not take a tap. A double tap lands inside it; a person reaching for the mic does not. */
export const SEND_BEAT_MS = 600;
const micKnown = () => { try { return localStorage.getItem(MIC_KEY) === "1"; } catch { return true; } };
const knowMic = () => { try { localStorage.setItem(MIC_KEY, "1"); } catch { /* it is explained again next time */ } };
/** A phone has no Shift key, so Return is a new line there and the arrow sends. On a computer Enter sends. */
export const onPhone = () => window.innerWidth < 760 || (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches);
const CLIP = <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>;
const TEXTY = /\.(txt|md|csv|tsv|json|log)$/i;
export const MAX_FILES = 10;
/** Narrower than any phone since 2016 but the smallest, which is also a larger one with Display Zoom on. */
const SMALL = 360;

function FileChip({ f, onDrop }: { f: BoxFile; onDrop: () => void }) {
  const src = usePicture(f);
  return <span className="box-file">
    {src ? <img src={src} alt={f.name} /> : <span className="box-file-name">{f.name}</span>}
    <button type="button" aria-label={`Remove ${f.name}`} onMouseDown={(e) => e.preventDefault()} onClick={onDrop}><XClose className="ic" /></button>
  </span>;
}

interface Props {
  /** Whose box: what is typed is kept under it. Null keeps nothing (nobody is signed in). */
  boxKey: string | null;
  label: string;
  placeholder: string;
  /** The same hint for the smallest phone, where the whole one is cut off in the middle of a word. */
  shortHint?: string;
  /** Who it is for, kept with the words so a private line never comes back addressed to everyone. */
  to?: BoxDraft["to"];
  /** The tap. False: not taken, and everything stays in the box. */
  onSend: (s: Sent) => boolean | void;
  /** There is something in it, or there is not. Told only when that changes. */
  onFilled?: (filled: boolean) => void;
  /** An answer is on the way and he can stop it: the button an empty box shows. */
  onStop?: (() => void) | undefined;
  /** Beside the mic while the box is empty. */
  aside?: ReactNode;
  /** What the conversation has to say above the box. The box's own line comes before it: there is only ever one. */
  note?: Note | null;
  /** Who it is for: drawn right over the box. */
  above?: ReactNode;
}
/** How long the box keeps asking a server that does not answer for his words. He can go on typing meanwhile. */
const VOICE_PATIENCE_MS = 120_000;

const ChatBox = memo(forwardRef<ChatBoxHandle, Props>(function ChatBox({ boxKey, label, placeholder, shortHint, to = null, onSend, onFilled, onStop, aside, note = null, above }, handle) {
  const [draft, setDraft] = useState<BoxDraft>(() => {
    const kept = readBox(boxKey);
    // Whether kept words were pasted is known only if it was written down; unsure counts as pasted, so what they would save is shown first.
    return kept.text.trim() ? { ...kept, pasted: kept.pasted ?? kept.text.trim() } : kept;
  });
  const now = useRef(draft); now.current = draft;
  const [why, setWhy] = useState<string | null>(null);
  const [micAsk, setMicAsk] = useState(false);
  const [sendAfter, setSendAfter] = useState(false);
  const composing = useRef(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const base = useRef<string | null>(null);
  const keep = (next: BoxDraft) => keepBox(boxKey, { ...next, text: base.current ?? next.text, to });
  const change = (next: BoxDraft) => { now.current = next; setDraft(next); keep(next); };
  const words = (text: string) => { if (!text.trim()) landed.current = null; change({ ...now.current, text, pasted: now.current.pasted && text.includes(now.current.pasted) ? now.current.pasted : null }); };
  useEffect(() => { keep(now.current); }, [boxKey, to?.id, to?.seat]);

  // WORDS BEING HEARD ARE SHOWN, NOT YET HIS DRAFT (26 December 2026). While he talks the words come into the box as a preview and are replaced
  // as they change; what the recording says replaces them for good. Until then they are not the draft: the kept draft, Send and the arrow all go
  // by what is settled (`settled`), exactly as they did when the box stayed empty until he stopped. So a tap on Send never sends a preview, and an
  // app that closes mid-sentence does not keep preview words that the recording would then write a second time.
  const hearingNow = useRef("");
  const settled = () => (hearingNow.current && base.current !== null ? base.current : now.current.text);
  const show = (text: string, more: Partial<BoxDraft> = {}) => change({ ...now.current, ...more, text });
  /** The box's words were changed by him (a key, a paste) while words were still being heard. What is his is kept as settled; the heard words go
   *  on being replaced where they stand. False when nothing is being heard, or he changed the heard words themselves: then all of it is his. */
  const keepHeard = (v: string): boolean => {
    const heard = hearingNow.current;
    const at = base.current !== null && heard ? v.lastIndexOf(heard) : -1;
    if (at < 0) { hearingNow.current = ""; base.current = null; return false; }
    const before = v.slice(0, at), after = v.slice(at + heard.length);
    base.current = after ? before + after.replace(/^ /, "") : before.replace(/ $/, "");
    return true;
  };
  const micOwner = useOptionalSession()?.user?.id ?? null;
  // Names he has put right before land the way he spells them (rules/useSpellings.ts). `landed`: everything as it was heard, until it is sent.
  const spellings = useSpellings(), landed = useRef<string | null>(null);
  /** Words that are in for good: his the moment they are here, and kept beside the box as they were heard. */
  const land = (heard: string) => {
    const said = spellings.heard(heard), text = spokenInto(base, now.current.text, said, true);
    if (said) landed.current = landed.current === null ? text : joinSpoken(landed.current, said);
    words(text);
  };
  const [seen, setSeen] = useState(false);
  const dictation = useDictation({
    onText: (heard, final) => {
      if (final) { hearingNow.current = ""; land(heard); return; }
      const said = spellings.heard(heard);
      hearingNow.current = said;
      show(spokenInto(base, now.current.text, said, false));
    },
    onLate: (heard) => lateWords(boxKey, spellings.heard(heard)), patience: VOICE_PATIENCE_MS, live: true, keep: boxKey, warm: seen,
    onClipped: () => { clipped.current = true; },
  });
  // THE SWITCH IS OFFERED WHERE IT IS NEEDED, ONCE (speech/micReady.ts). A recording that began with a voice already there lost the start of a
  // word, and the only cure is a microphone that is open before the tap, which is this person's own switch. So when that has just happened, and
  // the words are in, it is offered one time on this phone for this account. Their tap turns it on; what it means is said at once, with Undo.
  const clipped = useRef(false);
  useEffect(() => {
    if (dictation.status !== "idle" || !clipped.current) return;
    clipped.current = false;
    offerMicReady(micOwner);
  }, [dictation.status, micOwner]);
  // Is this box the one on the screen? Only then may a microphone the person chose to keep ready be open for it.
  useEffect(() => {
    const el = area.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((e) => setSeen(e.some((x) => x.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => (boxKey ? hearBox(boxKey, (said) => land(said)) : undefined), [boxKey]);
  const hearing = dictation.status === "listening" || dictation.status === "transcribing";
  const filled = (hearingNow.current && base.current !== null ? base.current : draft.text).trim() !== "" || draft.files.length > 0;
  const tell = useRef(onFilled); tell.current = onFilled;
  useEffect(() => { tell.current?.(filled); }, [filled]);
  // He is talking or typing here: the conversation holds its cards until he stops (box/capturing.ts).
  useEffect(() => { noteCapture(boxKey, { hearing, words: draft.text.trim() !== "" }); }, [boxKey, hearing, draft.text]);
  useEffect(() => () => endCapture(boxKey), [boxKey]);

  useImperativeHandle(handle, () => ({
    draft: () => ({ ...now.current, text: settled() }),
    give: (d, force = false) => {
      const empty = !settled().trim() && now.current.files.length === 0;
      if (!force && (!empty || composing.current || sendAfter)) return false;
      const next = { text: d.text ?? "", files: d.files ?? [], pasted: d.pasted ?? null, was: d.was ?? null };
      if (!force && (hearing || hearingNow.current)) {
        // A returned send must wait for its own turn. An ordinary draft can go
        // before a preview, just like a paste. Only the draft is kept.
        if (d.was || !hearingNow.current) return false;
        base.current = next.text;
        show(joinSpoken(next.text, hearingNow.current), next);
        return true;
      }
      // Do not release the failed queue entry until its replacement is safe on disk.
      if (!force && d.was && !keepBox(boxKey, { text: d.text ?? "", files: d.files ?? [], ...d, to: d.to ?? to })) return false;
      base.current = null;
      hearingNow.current = "";
      landed.current = null;
      change(next);
      return true;
    },
    focus: () => area.current?.focus(),
  }));

  const take = (list: File[]) => {
    setWhy(null);
    for (const f of list) {
      const mime = f.type || (/\.(heic|heif)$/i.test(f.name) ? "image/heic" : /\.pdf$/i.test(f.name) ? "application/pdf" : "");
      if (/^text\//.test(mime) || mime === "application/json" || TEXTY.test(f.name)) {
        // A text file is words: they go in the box, where he can see and change them.
        void f.text().then((t) => { const add = `${f.name}\n${plainBreaks(t).trim()}`; const was = settled(), text = was.trim() ? `${was}\n\n${add}` : add;
          // A file's words are his at once, heard words or not: they join what is settled, and what is being heard goes on after them.
          if (hearingNow.current && base.current !== null) { base.current = text; show(joinSpoken(text, hearingNow.current), { pasted: add }); }
          else change({ ...now.current, text, pasted: add }); }, () => setWhy(`Couldn’t Read ${f.name}`));
        continue;
      }
      // A photo is made light before it goes up (box/picture.ts), so a big one is no reason to turn it away.
      if (f.size > (/^image\//.test(mime) ? MAX_PICKED : MAX_UPLOAD_BYTES)) { setWhy(UPLOAD_TOO_BIG_MESSAGE); continue; }
      if (!ALLOWED_UPLOAD_TYPES.includes(mime) && !/^image\//.test(mime)) { setWhy("Pictures, PDFs and Text Files Only"); continue; }
      if (now.current.files.length >= MAX_FILES) { setWhy(`${MAX_FILES} Files at a Time`); break; }
      change({ ...now.current, files: [...now.current.files, keepFile(mime === f.type ? f : new File([f], f.name, { type: mime }))] });
    }
  };
  const drop = (id: string) => { dropFile(id); change({ ...now.current, files: now.current.files.filter((f) => f.id !== id) }); };
  // A SECOND TAP ON SEND IS NOT A TAP ON THE MIC (10/10 item 30, found by the release journeys). The moment the words go the box is
  // empty and the microphone stands exactly where the arrow was, so a double tap sent the message and then started a recording (or, the
  // first time, opened the microphone's explainer over the thread). For a beat after a send the mic does not take a tap. Send itself is
  // never held: it is off only when the box is empty.
  const sentAt = useRef(0);
  // TALK, THEN ONE TAP (Dave, 26 December 2026: "I shouldn't have to hit a lot of buttons. It should just be easy."). It was mic, stop, wait for
  // the words, Send. Now the arrow is there while he talks: a tap on it ends the recording and the message goes the moment its words are in,
  // all of it together. Nothing is sent that he did not tap Send for, and nothing goes if the words did not come: they wait with Try Again.
  const send = () => {
    const d = now.current, text = settled().trim();
    if (hearing) { setSendAfter(true); if (dictation.status === "listening") dictation.stop(); return; }
    if (!text && d.files.length === 0) return;
    try {
      if (onSend({ text, files: d.files, pasted: d.pasted && text.includes(d.pasted) ? d.pasted : null, again: sameAgain(d.was, text, d.files), ...(landed.current !== null && landed.current.trim() !== text ? { heard: landed.current } : {}) }) === false) return;
    } catch (e) {
      if (!(e instanceof BoxStorageError)) throw e;
      setWhy("Not Sent · Free Up Storage and Tap Send Again");
      return;
    }
    base.current = null;
    hearingNow.current = "";
    landed.current = null;
    setWhy(null);
    change({ text: "", files: [] });
    sentAt.current = Date.now();
  };

  const sendNow = useRef(send); sendNow.current = send;
  useEffect(() => {
    if (!sendAfter || dictation.status === "listening" || dictation.status === "transcribing") return;
    setSendAfter(false);
    if (dictation.status === "idle") sendNow.current();
  }, [sendAfter, dictation.status]);

  const speak = () => { stopSpeaking(); spellings.look(); dictation.start(); };
  const own: Note | null = why ? { id: "file", text: why, onAway: () => setWhy(null) }
    : dictation.status === "error" && dictation.error ? { id: "voice", text: dictation.canRetry ? overTryAgain(dictation.error) : dictation.error, onAway: dictation.aside,
      ...(dictation.canRetry ? { act: { label: "Try Again", onClick: dictation.retry } } : {}) } : null;
  const said = own ?? note;
  return <>
    {hearing ? <VoiceLine writing={dictation.status === "transcribing"} again={dictation.again} sending={sendAfter} startedAt={dictation.startedAt} onCancel={() => { setSendAfter(false); dictation.cancel(); }} /> : said && <BoxNote key={said.id} note={said} />}
    {above}
    {draft.files.length > 0 && <div className="box-files">{draft.files.map((f) => <FileChip key={f.id} f={f} onDrop={() => drop(f.id)} />)}</div>}
    <div className="quietHome inputbar chat-bar"><div className="compose">
      <input ref={picker} className="visually-hidden-input" type="file" multiple tabIndex={-1} aria-hidden="true" accept="image/*,application/pdf,text/*,.csv,.md,.json"
        onChange={(e) => { take([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <button type="button" className="chat-attach" aria-label="Attach a File" onMouseDown={(e) => e.preventDefault()} onClick={() => picker.current?.click()}>{CLIP}</button>
      <div className="chat-grow" data-words={draft.text + " "}>
        <textarea ref={area} rows={1} className="chat-box" aria-label={label} enterKeyHint={onPhone() ? "enter" : "send"} value={draft.text}
          placeholder={shortHint && window.innerWidth < SMALL ? shortHint : placeholder}
          onChange={(e) => { const v = e.target.value; if (keepHeard(v)) show(v); else words(v); }}
          onPaste={(e) => {
            const files = [...(e.clipboardData.files ?? [])];
            const raw = e.clipboardData.getData("text");
            // A picture copied from a page brings its address along as text; the picture is what he meant.
            if (files.length) { e.preventDefault(); take(files); return; }
            const text = plainBreaks(raw);
            const b = e.currentTarget, whole = b.value.slice(0, b.selectionStart) + text + b.value.slice(b.selectionEnd), at = b.selectionStart + text.length;
            if (!text) return;
            e.preventDefault();
            if (keepHeard(whole)) show(whole, { pasted: cleanPaste(text) });
            else change({ ...now.current, text: whole, pasted: cleanPaste(text) });
            requestAnimationFrame(() => { b.setSelectionRange(at, at); if (at === whole.length) b.scrollTop = b.scrollHeight; });
          }}
          onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
          onKeyDown={(e) => { if (!composing.current && e.nativeEvent.keyCode !== 229 && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && (e.metaKey || e.ctrlKey || !onPhone())) { e.preventDefault(); send(); } }} />
      </div>
      {!filled && !hearing && aside}
      {!filled && !hearing && onStop ? <button type="button" key="stop" className="chat-send chat-stop" aria-label="Stop" onClick={onStop}><span className="chat-stop-mark" /></button>
        : dictation.supported ? <button type="button" key="mic" aria-pressed={dictation.status === "listening"}
          {...(dictation.status === "listening" ? { className: "chat-stop" } : filled || hearing ? { className: "chat-attach" } : {})} onMouseDown={(e) => e.preventDefault()} aria-label={dictation.status === "listening" ? "Stop Listening" : "Speak"}
          onPointerDown={() => { if (dictation.status !== "listening" && Date.now() - sentAt.current >= SEND_BEAT_MS && micKnown()) dictation.ready(); }}
          onClick={() => { if (dictation.status === "listening") dictation.stop(); else if (Date.now() - sentAt.current < SEND_BEAT_MS) return; else if (micKnown()) speak(); else setMicAsk(true); }}>{dictation.status === "listening" ? <span className="chat-stop-mark" /> : <Mic size={18} />}</button>
        : null}
      {/* The arrow keeps the keyboard up: the press never takes the focus off the words. */}
      {(filled || hearing || (!dictation.supported && !onStop)) && <button type="button" key="send" className="chat-send" aria-label="Send" aria-pressed={sendAfter || undefined} disabled={!filled && !hearing} onMouseDown={(e) => e.preventDefault()} onClick={send}>↑</button>}
    </div></div>
    {micAsk && <OptionsSheet title="Talk Instead of Typing" onClose={() => setMicAsk(false)} rows={[
      { key: "why", icon: "sound", label: "Your Phone Will Ask to Use the Microphone" },
      { key: "what", icon: "text", label: "Your Words Land in This Box to Check First" },
      { key: "go", icon: "check", label: "Start Talking", onClick: () => { knowMic(); setMicAsk(false); speak(); } },
      { key: "no", icon: "cancel", label: "Not Now", onClick: () => setMicAsk(false) },
    ]} />}
  </>;
}));
export default ChatBox;
