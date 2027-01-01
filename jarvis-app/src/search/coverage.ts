// WHAT A SEARCH DID NOT COVER (10/10 item 17). Astra: "Show unknown or incomplete coverage on missing evidence." A search that found
// nothing has not shown there is nothing: a list that could not be read, a mailbox that is not connected or was last read days ago, and
// mail that could not be asked are said, in a few words, beside the answer. What is always said is what makes a FOUND answer incomplete;
// the rest is said only when nothing was found, so an ordinary answer stays one line. Pure.
import { shortDate } from "../shared/dateFormat";
import { lineCase } from "../shared/casing";

export const INBOX_ONLY = "Saved Inbox Only";
export interface MailboxLike { state: string; last_sync_at?: string | null }
export interface Coverage { always: string[]; onMiss: string[] }

/** `accounts` null: mail could not be asked at all (signed out, offline, or the read failed). `searched`: the mail search itself answered. */
export function coverageOf(unread: readonly string[], accounts: readonly MailboxLike[] | null, searched: boolean, today: string, partial = false, inboxOnly = false): Coverage {
  const always = unread.map((u) => `Couldn’t Read ${u}`), onMiss: string[] = [];
  if (accounts === null) onMiss.push("Mail Not Searched");
  else if (accounts.length === 0) onMiss.push("Mail Not Connected");
  else {
    const off = accounts.filter((a) => a.state !== "connected").length;
    const on = accounts.filter((a) => a.state === "connected");
    if (off > 0) always.push(lineCase(`${off} ${off === 1 ? "mailbox" : "mailboxes"} not connected`));
    if (on.length > 0 && !searched) always.push("Mail Not Searched");
    else if (on.length > 0) {
      if (inboxOnly) always.push(INBOX_ONLY);
      if (partial) always.push("Some Saved Mail Not Checked");
      // The oldest read among his connected mailboxes is how far the search can be trusted to reach.
      const reads = on.map((a) => (a.last_sync_at ? a.last_sync_at.slice(0, 10) : ""));
      if (reads.some((r) => !r)) always.push("Mail Not Read Yet");
      else { const oldest = reads.sort()[0]!; if (oldest < today) always.push(`Mail Read to ${shortDate(oldest)}`); }
    }
  }
  return { always, onMiss };
}
