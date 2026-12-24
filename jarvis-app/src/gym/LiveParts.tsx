import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Mic } from "../shared/icons";
import { lineMark, type LineIcon } from "../shared/lineIcons";
import type { SetDraft } from "./nextSet";
import type { Talk } from "./useSetTalk";

// THE PARTS OF THE PAGE HE LOGS ON (Dave handed the whole workout redesign over on 24 December 2026, "a new design"; the pictures are
// 05 to 18). Voice first: one large button talks, one beside it says he did what was planned, and a tap on a number types. The parts
// draw and report; every number, every write and every rule is the session screen's. Styles: styles/liveLog.css.

/** Where he is in the whole workout: one mark a set, a gap between lifts. */
export function Marks({ lifts, label }: { lifts: { done: number; total: number; on: boolean; skipped: boolean }[]; label: string }) {
  return (
    <div className="wl-marks" role="img" aria-label={label}>
      {lifts.map((l, i) => (
        <b key={i} className={l.skipped ? "off" : undefined}>
          {Array.from({ length: Math.max(1, l.total, l.done) }, (_, n) => <u key={n} className={n < l.done ? "d" : l.on && n === l.done ? "n" : undefined} />)}
        </b>
      ))}
    </div>
  );
}

export function LiveIcon({ name, className }: { name: LineIcon; className?: string }) {
  return <span className={"wl-ic" + (className ? " " + className : "")} aria-hidden="true">{lineMark(name).glyph}</span>;
}

/** A set that is saved: the green check, its name, its numbers (a tap opens it to fix), and Undo on the one just saved. */
export function SetLine({ name, onOpen, openLabel, value, note, best, onUndo, lit }: {
  name: string; value: ReactNode; openLabel?: string; onOpen?: () => void;
  note?: string | undefined; best?: boolean; onUndo?: (() => void) | undefined;
  /** The line that is being changed: it wears the field's outline. */
  lit?: boolean;
}) {
  return (
    <div className={"wl-set" + (lit ? " lit" : "")}>
      <Check className="ic wl-ok" />
      <span className="wl-n">{name}</span>
      {onOpen
        ? <button type="button" className={"wl-v" + (best ? " best" : "")} aria-label={openLabel} onClick={onOpen}>{value}</button>
        : <span className={"wl-v" + (best ? " best" : "")}>{value}</span>}
      {best && <span className="wl-best">New Best</span>}
      {note && <span className="wl-note">{note}</span>}
      {onUndo && <button type="button" className="wl-link" onClick={onUndo}>Undo</button>}
    </div>
  );
}

/** The set he is on. */
export function Field({ title, state, calm, children, action }: { title: string; state?: string; calm?: boolean; children: ReactNode; action?: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  // The set he is on is never under the buttons, however many sets are above it.
  useEffect(() => {
    const t = setTimeout(() => {
      const el = box.current, scroller = el?.closest<HTMLElement>(".app-scroll"), dock = document.querySelector(".wl-page .logbar");
      if (!el || !scroller || !dock) return;
      const under = el.getBoundingClientRect().bottom + 12 - dock.getBoundingClientRect().top;
      if (under > 0) scroller.scrollTop += Math.min(under, el.getBoundingClientRect().top - 110);
    }, 0);
    return () => clearTimeout(t);
  }, [title, state]);
  return (
    <section className={"wl-field" + (calm ? " calm" : "")} ref={box}>
      <div className="wl-fh"><b>{title}</b>{state && <span role="status">{state}</span>}{action}</div>
      {children}
    </section>
  );
}

export type NumKey = "w" | "r" | "v" | "t";
export interface NumPart { key: NumKey; /** For a screen reader: "Set 1 Weight". */ label: string; unit?: string }

/** The numbers, large enough to read from the floor. Each is a real field: a tap puts the page's own number pad up, never the
 *  phone's keyboard (inputmode none), and a keyboard that is plugged in still types into it. */
export function BigNumbers({ parts, values, guess, small, on, onOpen, onChange, onEnter, onLeave }: {
  parts: NumPart[]; values: SetDraft;
  /** The app's guess, not his yet: drawn lighter. */
  guess?: boolean; small?: boolean; on?: NumKey | null;
  onOpen: (k: NumKey) => void; onChange: (k: NumKey, v: string) => void; onEnter: () => void; onLeave: () => void;
}) {
  // Five digits still stand on one line, and six.
  const long = parts.reduce((n, p) => n + (values[p.key] ?? "").replace(".", "").length, 0);
  return (
    <div className={"wl-big" + (small || long > 5 ? " s" : long > 4 ? " m" : "") + (guess ? " guess" : "")}>
      {parts.map((p, i) => (
        <span className="wl-num" key={p.key}>
          {i > 0 && <span className="wl-x" aria-hidden="true">{p.key === "t" ? "in" : "×"}</span>}
          <span className="wl-size" data-v={values[p.key] || "–"}><input
            className={"wl-in" + (on === p.key ? " on" : "")} inputMode="none" autoComplete="off" enterKeyHint="done" aria-label={p.label}
            value={values[p.key] ?? ""} placeholder="–" size={1}
            onFocus={(e) => { e.currentTarget.select(); onOpen(p.key); }}
            onChange={(e) => { const v = e.target.value.replace(",", ".").replace(/[^\d.]/g, ""); if (/^\d{0,5}(\.\d{0,2})?$/.test(v)) onChange(p.key, v); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onEnter(); } }}
            onBlur={(e) => { if (!(e.relatedTarget as HTMLElement | null)?.classList.contains("wl-in")) onLeave(); }}
          /></span>
          {p.unit && <span className="wl-lb">{p.unit}</span>}
        </span>
      ))}
    </div>
  );
}

/** Two choices under a question, or one. The first is the one that keeps going. */
export function Pair({ children }: { children: ReactNode }) { return <div className="wl-pair">{children}</div>; }

/** The page's own number pad. Pressing a key never takes the cursor off the number it types into. */
export function NumberPad({ onKey, children }: { onKey: (k: string) => void; children: ReactNode }) {
  return (
    <div className="wl-pad" role="group" aria-label="Number Pad">
      <div className="wl-keys">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"].map((k) => (
          <button type="button" key={k} aria-label={k === "del" ? "Delete Digit" : k === "." ? "Point" : k} onClick={() => onKey(k)}>{k === "del" ? "⌫" : k}</button>
        ))}
      </div>
      {children}
    </div>
  );
}

/** Says for itself how the talk is going: the words on it change, and the bars move with his voice. */
export function TalkButton({ talk, label, small, disabled }: { talk: Talk; label: string; small?: boolean; disabled?: boolean }) {
  const { state, speaking } = talk;
  const hearing = state === "listening" || state === "answering";
  const words = speaking ? "Reading It Back" : state === "listening" ? "Listening" : state === "answering" ? "Say “Save It”" : state === "writing" ? "Writing It Down" : label;
  return (
    <button type="button" className={"wl-talk" + (small ? " s" : "") + (hearing ? " on" : "")} aria-pressed={hearing} disabled={disabled || state === "writing"}
      onClick={() => { if (hearing) talk.stop(); else talk.start(); }}>
      {hearing ? <Bars level={talk.level} /> : <Mic className="ic" aria-hidden="true" />}
      <span>{words}</span>
    </button>
  );
}

const SHAPE = [0.35, 0.6, 1, 0.75, 0.5];
function Bars({ level }: { level: number }) {
  const up = Math.min(1, level * 6);
  return <span className="wl-wave" aria-hidden="true">{SHAPE.map((s, i) => <i key={i} style={{ height: `${6 + 26 * s * up}px` }} />)}</span>;
}

/** The second button: what was planned, in one tap. Its name says what it will log. */
export function DidIt({ words, small, label, onClick, disabled }: { words: string; small?: string; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="wl-did" aria-label={label} onClick={onClick} disabled={disabled}>
      <span><Check className="ic" aria-hidden="true" />{words}</span>
      {small && <small>{small}</small>}
    </button>
  );
}
export function StopTalk({ onClick }: { onClick: () => void }) {
  return <button type="button" className="wl-did" onClick={onClick}><span><i className="wl-sq" aria-hidden="true" />Stop</span></button>;
}

/** Whether the phone has a connection, as it changes. Talking needs one; saving never does. */
export function useOnline(): boolean {
  const now = () => typeof navigator === "undefined" || navigator.onLine !== false;
  const [on, set] = useState(now);
  useEffect(() => {
    const t = () => set(now());
    window.addEventListener("online", t); window.addEventListener("offline", t);
    return () => { window.removeEventListener("online", t); window.removeEventListener("offline", t); };
  }, []);
  return on;
}
