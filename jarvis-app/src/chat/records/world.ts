// WHAT AN ANSWER IS BUILT FROM. His lists come off the desk, read once for the line he said; what lives somewhere else (his mail, his typed
// balances, the assistants' work, this and the other conversations) is handed in as a read that says null when it could not be made, so an
// answer can say so and never call it empty.
import type { ChatMessage } from "../ChatService";
import type { AboutRecord } from "../aboutRecord";
import type { Prior } from "../answers";
import type { Desk } from "../desk";
import type { MailDates, MailFound } from "../searchMail";
import type { InboxRow } from "../../email/emailClient";
import type { Everything } from "../../search/everything";
import type { RoomMessage, WorkItem } from "../../hub/hubClient";
import type { Member } from "../team";
import type { FlagsNow, Looked, NeedsNow, TheirAsks } from "./flagged";
import type { Account } from "../../money/types";
import type { LearnedRule } from "../../rules/LearnedRulesService";
import type { WeatherSnapshot } from "../../weather/weather";
import type { Question } from "./question";
import type { Refs } from "../oneThing";

export interface Elsewhere {
  /** This conversation, his line last. */
  history: readonly ChatMessage[];
  prior: Prior | null;
  about?: AboutRecord | null;
  pin?: string;
  /** Every list one search reads (search/everything.ts), private areas already out. */
  everything: (withDeleted?: boolean) => Promise<Everything>;
  mail?: (words: string, spans?: MailDates) => Promise<MailFound>;
  /** The newest message from this address, and when. */
  lastMail?: (email: string) => Promise<{ at: string; subject: string; threadId: string } | null>;
  /** The newest of his inbox, newest first. Null: it could not be read. */
  inbox?: () => Promise<readonly InboxRow[] | null>;
  /** What he wrote to somebody about a thing, in his own sent mail, word for word. Null: it could not be looked for. */
  wrote?: (who: string, about: string) => Promise<{ quote: string; dateISO: string; subject: string; threadId: string }[] | null>;
  /** A whole message, by thread or message id. */
  letter?: (id: string) => Promise<{ from: string; subject: string; text: string; at?: string } | null>;
  jobs?: () => Promise<readonly WorkItem[] | null>;
  /** His assistants, by every name he has for them (chat/team.ts). */
  agents?: () => Promise<readonly Member[]>;
  /** What they flagged from his own day, which of them may see it, and what of theirs is still open (records/flagged.ts). Null: it could not be read.
   *  Absent: this account is not signed in, so there is nobody to ask. */
  flags?: () => Promise<FlagsNow | null>;
  /** When each of them last had his day in front of it. */
  looked?: () => Promise<readonly Looked[] | null>;
  /** The newest of what was said in the Room, oldest first. */
  room?: () => Promise<readonly RoomMessage[] | null>;
  /** Their questions, what waits for his OK, and what went wrong. */
  asked?: () => Promise<TheirAsks | null>;
  /** What needs him, as Needs You draws it. Null: that list has not read yet. */
  needs?: () => NeedsNow | null;
  /** Balances he typed on his accounts. */
  accounts?: () => Promise<readonly Account[] | null>;
  /** Hours slept, by day, where he logs them. Null: he does not. */
  sleep?: () => Promise<readonly { date: string; hours: number }[] | null>;
  /** Days he trained. */
  workouts?: () => Promise<readonly { date: string; title: string }[] | null>;
  /** What the paycheck leaves: the same sum the Finances page shows. */
  left?: () => Promise<{ amount: number; short: boolean; payday: string } | null>;
  /** Today's and tomorrow's forecast for the place he gave. "no place": he has not given one. Null: it could not be read. */
  weather?: () => Promise<WeatherSnapshot | "no place" | null>;
  /** The stretches of a day he keeps for himself (work, dinner with his kids). */
  kept?: (day: string) => Promise<readonly { label: string; start: string; end: string }[]>;
  /** Tasks ticked off, by when. */
  ticked?: () => readonly { id?: string; t: number }[];
  learned?: () => Promise<readonly LearnedRule[]>;
  /** What his records hold nearest these words, each line saying where it is from (records/found.ts). */
  closest?: (words: string, kinds?: readonly string[]) => Promise<{ lines: string[]; refs: Refs } | null>;
  /** Everything said in every conversation, oldest first. */
  allSaid?: () => Promise<readonly ChatMessage[]>;
}
export interface World extends Elsewhere { desk: Desk; ask: Question }
export type { Refs };
