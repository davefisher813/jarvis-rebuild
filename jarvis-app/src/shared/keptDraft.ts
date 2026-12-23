import { useEffect, useRef, useState } from "react";
import { draftStore } from "./draftStore";
import { fmtTime } from "../schedule/calendar";
import { weekdayShortDate } from "./dateFormat";

// A WHOLE FORM'S DRAFT, WITH ITS TIME (M048 / fine:55, Dave, 22 December 2026: "Save draft locally > Show pending > Confirm server save",
// "Restore with timestamp"). draftStore keeps one line; this keeps every field of a new record, and when it was last typed, so a sheet
// reopened after the app was closed says "Draft from 2:10 PM" over what is already filled in. It is spent by a save that landed and by
// Cancel; a tap outside the sheet, a closed app or a dead battery keep it. Only a new record has one: a draft laid over a record that
// already exists could put an older value back.
export interface KeptDraft<T> { v: Partial<T>; at: number | null; key: string; on: boolean; spend: () => void; spent: { current: boolean } }

export function useKeptDraft<T extends object>(key: string, on: boolean): KeptDraft<T> {
  const spent = useRef(false);
  const [found] = useState<{ v: Partial<T>; at: number } | null>(() => {
    if (!on) return null;
    try {
      const d = JSON.parse(draftStore(key).read() || "null") as { v?: Partial<T>; at?: number } | null;
      return d && d.v && typeof d.v === "object" && typeof d.at === "number" ? { v: d.v, at: d.at } : null;
    } catch { return null; }
  });
  return { v: found?.v ?? {}, at: found?.at ?? null, key, on, spent, spend: () => { spent.current = true; if (on) draftStore(key).clear(); } };
}

/** Written on every change. The form as it opened is not a draft, so nothing is kept until a field is different. */
export function useKeepDraft<T extends object>(d: KeptDraft<T>, value: T): void {
  const text = JSON.stringify(value);
  const last = useRef(text);
  const { on, key, spent } = d;
  useEffect(() => {
    if (!on || text === last.current) return;
    last.current = text;
    spent.current = false;
    draftStore(key).write(JSON.stringify({ at: Date.now(), v: JSON.parse(text) as T }));
  }, [text, on, key, spent]);
}

/** "Draft from 2:10 PM", with the day before it when it was not today. */
export function draftWord(at: number, now: Date = new Date()): string {
  const d = new Date(at);
  const t = fmtTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const day = d.toDateString() === now.toDateString() ? "" : weekdayShortDate(iso) + ", ";
  return `Draft from ${day}${t.time} ${t.ap}`;
}
