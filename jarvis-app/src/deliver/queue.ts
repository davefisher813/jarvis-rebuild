// WHAT NEEDS HIM, READ OUT WHEN HE ASKS ("what needs me?", 27 December 2026: the model was asked, and with the AI off the line waited for it). Needs You's
// own list leaves its lines here, in its own order and with its own count (today/Remodel.tsx), and the conversation says them (chat/records/flagged.ts): one
// list, so the page, the mark on the menu and the chat cannot disagree. Nothing is stored. Null: the list is not running, or has not read yet.
export interface NeedLine { title: string; /** Why it is in front of him, a few words each. */ why?: readonly string[]; /** The thing underneath ("task:<id>"), so its line opens it. */ about?: string }
export interface NeedsNow { count: number; lines: readonly NeedLine[]; /** His assistants could not be read, so an all-clear is not one. */ unread?: true }

let now: NeedsNow | null = null;
export const needsNow = (): NeedsNow | null => now;
export const setNeedsNow = (n: NeedsNow | null): void => { now = n; };
/** A copy of the list that leaves the screen takes back only what it said itself. */
export const dropNeedsNow = (mine: NeedsNow | null): void => { if (mine && now === mine) now = null; };
