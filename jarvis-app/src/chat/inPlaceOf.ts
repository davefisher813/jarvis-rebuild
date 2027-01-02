import { useMemo, useSyncExternalStore } from "react";
import { askOf, canUndo, didThings } from "./ask";
import type { ChatMessage } from "./ChatService";
import type { ChatMessageData } from "./types";

// A CHANGED LINE STANDS FOR THE FIRST ONE (2 January 2027; Dave: the chat is to operate "exactly the way Muse operates"). Edit and Resend put his words back in the box and
// they went out as one more line: "remind me to call Kim at 9", changed to 10, was two reminders, and "milk and eggs" changed to "milk and bread" was both. What the first
// one did is taken back by its own Undo before the changed one is read, and the two of them leave the conversation together. What cannot be taken back (he changed it since, it
// is with his agents, it was sent) stays where it is, with the line that asked for it.
//
// It is said above the box while he is changing it, and the X there keeps both. It is kept with the draft, by account and conversation, so an app closed halfway still knows.
// A line from another day is only a start for a new one, and nothing it did is touched.
//
// The same goes for another try at an answer: the first one leaves when there is a second, and until then it is the answer.
export interface Instead { id: string; text: string }
/** That line as the new one takes it on: the picture that went with it (in the first line's folder, `of`), what it answered, and his marks. It is worked out in the tap and kept
 *  with the send, so an app closed on it loses nothing. */
export type TakesOn = Instead & Pick<ChatMessageData, "files" | "reply" | "star" | "pin">;
export const takesOn = (m: ChatMessage): TakesOn => {
  const d = m.data, files = (d.files ?? []).flatMap((f) => (f.path ? [{ name: f.name, mime: f.mime, path: f.path, of: f.of ?? m.id }] : []));
  return { id: m.id, text: d.text, ...(files.length ? { files } : {}), ...(d.reply ? { reply: d.reply } : {}), ...(d.star ? { star: d.star } : {}), ...(d.pin ? { pin: d.pin } : {}) };
};

const KEY = "haigen.instead.v1:";
const ears = new Set<() => void>(), here = new Map<string, string>();
const listen = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
const raw = (key: string): string => { try { return localStorage.getItem(KEY + key) ?? here.get(key) ?? ""; } catch { return here.get(key) ?? ""; } };
const read = (s: string): Instead | null => { try { const v = JSON.parse(s || "null") as Instead | null; return v && typeof v.id === "string" && typeof v.text === "string" ? v : null; } catch { return null; } };

export const insteadOf = (key: string): Instead | null => read(raw(key));
export function setInstead(key: string, v: Instead | null): void {
  const s = v ? JSON.stringify({ id: v.id, text: v.text }) : "";
  try { if (s) localStorage.setItem(KEY + key, s); else localStorage.removeItem(KEY + key); } catch { /* private mode: for as long as the app is open */ }
  if (s) here.set(key, s); else here.delete(key);
  ears.forEach((f) => f());
}
export function useInstead(key: string): Instead | null {
  const s = useSyncExternalStore(listen, () => raw(key));
  return useMemo(() => read(s), [s]);
}

/** A line of his and everything that came of it, up to the next thing he said. Empty: it is not there. */
export function turnOf(list: readonly ChatMessage[], id: string): ChatMessage[] {
  const at = list.findIndex((m) => m.id === id), next = at < 0 ? -1 : list.findIndex((m, i) => i > at && m.data.role === "user");
  return at < 0 ? [] : list.slice(at, next < 0 ? undefined : next);
}
/** It came up beside his line and is no part of the answer to it: a suggestion, or a question from one of his agents. */
const beside = (m: ChatMessage): boolean => { const a = askOf(m); return a?.kind === "suggestion" || !!a?.by || m.data.provenance?.kind === "team"; };
/** He starred it, pinned it or answered it with a mark: it is his to keep. */
const marked = (m: ChatMessage): boolean => !!m.data.star || !!m.data.pin || !!m.data.react?.length;
/** It stands for something that is still so, or still going, or he marked it. */
function stays(m: ChatMessage): boolean {
  const p = m.data.provenance, a = askOf(m);
  if (marked(m)) return true;
  if (a) return a.state === "running" || (a.state !== "undone" && didThings(m));
  return !!p?.hand || !!p?.asked || !!p?.grant || p?.kind === "action";
}

/** Nothing that stands came of it: it was only answered, or asked about, or is still waiting to be read. */
export const cameToNothing = (list: readonly ChatMessage[], id: string): boolean => !turnOf(list, id).slice(1).some((m) => !beside(m) && stays(m));

export interface PlaceDeps {
  list(): Promise<readonly ChatMessage[]>;
  undo(id: string): Promise<void>;
  /** Out of the conversation. */
  leave(m: ChatMessage): Promise<unknown>;
  now(): number;
}
/** What the first line did is taken back, newest first, and it leaves with what was said to it. Done twice it does nothing twice. False: some of it still stands. */
export async function takeThePlaceOf(first: string, d: PlaceDeps): Promise<boolean> {
  for (const m of turnOf(await d.list(), first).slice(1).reverse()) if (!beside(m) && canUndo(askOf(m), d.now())) await d.undo(m.id);
  const [line, ...came] = turnOf(await d.list(), first), of = came.filter((m) => !beside(m)), left = of.filter(stays);
  if (!line) return true;
  const plans = new Set(left.map((m) => askOf(m)?.plan?.id));
  for (const m of of) if (!left.includes(m) && !plans.has(m.id)) await d.leave(m);
  if (left.length) return false;
  await d.leave(line);
  return true;
}

/** The card his first line was the answer to. The changed one is said to the same card, which asks again (asks.ts, reopen). */
export const answeredWith = (list: readonly ChatMessage[], first: string): ChatMessage | null => list.find((m) => askOf(m)?.said?.line === first) ?? null;

/** What an earlier try at a line only said: its answer, or that it was stopped. What it did, and what it asks of him, is no part of it, and an answer he marked is his to keep. */
export const onlySaid = (list: readonly ChatMessage[], line: string): ChatMessage[] =>
  turnOf(list, line).slice(1).filter((m) => {
    const p = m.data.provenance;
    return m.data.role === "jarvis" && !marked(m) && !beside(m) && !p?.ask && !p?.plan && !p?.hand && !p?.asked && !p?.grant && !p?.later && (p?.kind === "ai" || p?.kind === "error" || m.data.text === "Stopped");
  });
