// A LONG PASTE WITH NOTHING SAID ABOUT IT (Duet's line 45: "a 6,000-word paste: kept whole, says what it is, asks what he wants"). The words are
// in the conversation already, whole, under their own message. This says what they are and puts the few things that can be done with them as taps.
// Nothing in them is read as an instruction, because they are most likely somebody else's. Pure.
import type { AskOption } from "./ask";

/** From here on, words with no instruction of his are asked about and not read as something to do. */
export const LONG_WORDS = 1_200;
const count = (s: string) => (s.trim().match(/\S+/g) ?? []).length;
const comma = (n: number) => n.toLocaleString("en-US");

function looksLike(text: string): string {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean), head = lines.slice(0, 12).join("\n");
  if (/^(?:from|to|subject|sent|date|cc)\s*:/im.test(head)) return "An Email";
  if (/^\s*(?:import |export |function |const |class |#include|def |<\?php|<!doctype|<html|\{)/i.test(lines[0] ?? "")) return "Code";
  if (lines.length > 8 && lines.filter((l) => /^(?:[-*•·]|\d{1,3}[.)])\s/.test(l)).length > lines.length * 0.5) return "A List";
  if (lines.length > 8 && lines.filter((l) => /^(?:\[?\d{1,2}[:/]\d{2}|[A-Z][\w .'-]{1,24}:\s)/.test(l)).length > lines.length * 0.4) return "A Conversation";
  return "A Document";
}

/** Long enough that it is told, not told to do: a long message of his own goes to the AI whole, and no part of it is acted on by a rule. */
export const isLong = (text: string): boolean => count(text) >= LONG_WORDS;

/** What to ask about it, or null: he wrote or said it himself, it is short enough to read, or he said what he wants. `pasted`: what was pasted of it. */
export function longPaste(text: string, pasted: string | null, line: string): { title: string; lines: string[]; options: AskOption[] } | null {
  if (!pasted) return null;
  const own = text.includes(pasted) ? text.replace(pasted, " ").trim() : "", body = own ? pasted : text;
  if (count(body) < LONG_WORDS || count(own) > 1) return null;
  const first = body.trim().split("\n").find((l) => l.trim())!.trim(), open = first.length > 70 ? first.slice(0, 69).replace(/\s+\S*$/, "") + "…" : first;
  return {
    title: "What Should I Do With This?",
    lines: [`${comma(count(body))} Words · ${looksLike(body)}`, `Opens With “${open}”`, "Nothing Was Saved or Done"],
    // The words are not copied into the card: each option names the message that holds them.
    options: [{ key: `note:${line}`, label: "Save It as a Note" }, { key: `pull:${line}`, label: "Pull Out Tasks and Dates" }, { key: `sum:${line}`, label: "Tell Me What It Says" }],
  };
}

/** Which of those he tapped, and about which message. */
export function longPick(key: string): { what: "note" | "pull" | "sum"; line: string } | null {
  const m = /^(note|pull|sum):(.+)$/.exec(key);
  return m ? { what: m[1] as "note" | "pull" | "sum", line: m[2]! } : null;
}
