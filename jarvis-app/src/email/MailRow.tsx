// ONE INBOX ROW (Email v1 spec 2026-10-08 sections 2.3, 4, 15 V01; the
// approved inbox visual of 2026-10-08). The contact badge (a sender's initials
// in a colour of their own, the same colour every time, from the category
// palette and never the brand red) with the unread dot at its shoulder; the
// sender, bold, and the time on line one; the subject; the first words of the
// message in the row's one grey; a chevron. The account rides after those words
// as small caps when more than one mailbox is in the list, and "Same Content"
// beside it when another connected mailbox holds the exact same Message-ID
// (3.3): a label, never a merge. The whole row is the door; in select mode the
// whole row is the selection circle's door instead (spec 11). The sender's circle
// is the one control inside the row: a real button (40px of paint, a 44px reach)
// that opens the contact sheet (issue 112, item 14; spec 2.3: one tap target for
// detail plus an avatar target for contact). A tap on it is its own and never
// opens the row; in select mode, or where the screen offers no contact sheet, it
// stays the plain mark.

import { memo } from "react";
import { Check, ChevronRight, Paperclip } from "../shared/icons";
import RowMenuButton from "../shared/RowMenuButton";
import MailSwipe from "../messages/MailSwipe";
import "../styles/mail-rows.css";
import { own, rowDoor } from "../shared/rowDoor";
import { faceSlot } from "../messages/rowAnatomy";
import { senderOf, whenShort } from "./format";
import { SAME_CONTENT, contactDoorLabel } from "./copy";
import { threadWord } from "./sections";
import { cleanSnippet } from "./snippet";
import type { InboxRow } from "./emailClient";
import type { GroupBadge } from "./contactResolve";
import { CatChip } from "../shared/CatChipLine";

/** Two letters for the badge: the first and last word of the name, else the address's first two. */
export function initialsOf(r: Pick<InboxRow, "from_name" | "from_address">): string {
  const words = r.from_name.replace(/["'(),.<>@]/g, " ").trim().split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w));
  if (words.length >= 2) return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  const local = r.from_address.split("@")[0] ?? "";
  return (local.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2) || "?").toUpperCase();
}

function MailRowBody({ row, accountLabel, now, onOpen, selecting = false, picked = false, onPick, sameContent = false, threadCount = 0, group, onContact, onArchive, onTrash }: {
  row: InboxRow;
  /** More than one mailbox is in the list, so each row says whose it is; empty when there is one. */
  accountLabel: string;
  now: Date;
  onOpen: (row: InboxRow) => void;
  /** Select mode: the row toggles its circle instead of opening. */
  selecting?: boolean;
  picked?: boolean;
  onPick?: (row: InboxRow) => void;
  /** Another connected mailbox holds this exact Message-ID (3.3). */
  sameContent?: boolean;
  /** Loaded messages in this message's thread, when two or more: a fact on the row, never a pill. */
  threadCount?: number;
  /** A saved contact's group badge (spec AC07): their first area as the unified chip, then +N. Absent: an unknown sender, no badge. */
  group?: GroupBadge;
  /** The sender's circle opens the contact sheet (issue 112, item 14). Absent: the circle is the plain mark it was. Keep it stable (useCallback), or every row redraws. */
  onContact?: (row: InboxRow) => void;
  /** SWIPE LEFT (Dave 2026-10-13: swipe is the standard): Archive and Delete, the mail rows' rail everywhere else in the app. Both stable. Absent, or in select mode, the row does not swipe. */
  onArchive?: (row: InboxRow) => void;
  onTrash?: (row: InboxRow) => void;
}) {
  const name = senderOf(row);
  const unread = !row.read;
  const subject = row.subject.trim() || "(No Subject)";
  const snippet = cleanSnippet(row.snippet);
  const tap = selecting && onPick ? () => onPick(row) : () => onOpen(row);
  const label = `${name} · ${subject}${unread ? " · Unread" : ""}${sameContent ? " · " + SAME_CONTENT : ""}`;
  const hue = faceSlot(row.from_address || name);
  const initials = initialsOf(row);
  // A row that swipes says so with one visible button to the same actions, where its chevron was (M024, fine:34; Dave, 22 December 2026).
  const draw = (menu?: () => void) => (
    <div className={"row mrow erow" + (picked ? " picked" : "")} {...rowDoor(tap)} aria-label={label}
      {...(selecting ? { "aria-pressed": picked } : {})}>
      {selecting && <span className={"sel-box" + (picked ? " on" : "")} aria-hidden="true">{picked && <Check className="ic" />}</span>}
      {onContact && !selecting && row.from_address.trim() ? (
        // The circle is the row's only control. Its tap is its own (own() stops it, and rowDoor ignores a click that landed on an
        // inner control), and so are its keys. The 44px reach is mail-rows.css's, drawn outside the 40px circle: nothing moves.
        <button type="button" className={"mav cat-fg-" + hue} aria-label={contactDoorLabel(name)} onClick={own(() => onContact(row))} onKeyDown={(e) => e.stopPropagation()}>
          {initials}
          {unread && <span className="munread" />}
        </button>
      ) : (
        <span className={"mav cat-fg-" + hue} aria-hidden="true">
          {initials}
          {unread && <span className="munread" />}
        </span>
      )}
      <div className="ms">
        <div className="mline1">
          <span className={"mfrom" + (unread ? " strong" : "")}>{name}</span>
          <span className="mwhen">{whenShort(row.internal_date, now)}</span>
        </div>
        <div className="msubj">
          {subject}
          {row.attachment_metadata.length > 0 && <Paperclip className="mclip" aria-label="Has Attachments" />}
        </div>
        {(group || snippet || accountLabel || sameContent || threadCount > 1) && (
          <div className="mline3">
            {/* THE SENDER'S GROUP LEADS THE LINE (Dave 2026-11-03, issue 112: yes to the badge), as a task row leads its second line
                with its area chip and the grey words after it. A mark, not a control: the circle is still the contact door. */}
            {group && <span className="mgroup"><CatChip category={group.category} />{group.more > 0 && <span className="mgroup-more">+{group.more}</span>}</span>}
            {snippet && <span className="msnip">{snippet}</span>}
            {accountLabel && <span className="macct">{accountLabel}</span>}
            {sameContent && <span className="macct msame">{SAME_CONTENT}</span>}
            {threadCount > 1 && <span className="mthread">{threadWord(threadCount)}</span>}
          </div>
        )}
      </div>
      {menu ? <RowMenuButton what={name} onMenu={menu} /> : !selecting && <ChevronRight className="mchev" aria-hidden="true" />}
    </div>
  );
  if (selecting || !onArchive || !onTrash) return draw();
  return <MailSwipe label={name} onArchive={() => onArchive(row)} onDelete={() => onTrash(row)}>{(menu) => draw(menu)}</MailSwipe>;
}

// A LONG LIST DOES NOT REDRAW EVERY ROW (slice 09; IMPLEMENTATION-SPEC.md 17:
// "500-row cache scroll free of repeated full-list rerenders"). The parent
// re-renders on every keystroke, card and sync; a row redraws only when its
// own row object, its label, its selection or its handlers changed, or the
// clock crossed a minute (the time words are minute-coarse). InboxList.test.tsx counts.
const sameMinute = (a: Date, b: Date): boolean => Math.floor(a.getTime() / 60000) === Math.floor(b.getTime() / 60000);
const MailRow = memo(MailRowBody, (a, b) => a.row === b.row && a.accountLabel === b.accountLabel && a.onOpen === b.onOpen && sameMinute(a.now, b.now)
  && a.selecting === b.selecting && a.picked === b.picked && a.onPick === b.onPick && a.sameContent === b.sameContent && a.threadCount === b.threadCount && a.group === b.group && a.onContact === b.onContact && a.onArchive === b.onArchive && a.onTrash === b.onTrash);
export default MailRow;
