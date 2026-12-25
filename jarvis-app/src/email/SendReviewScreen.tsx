// REVIEW THIS EXACT MESSAGE (docs/jarvis-unified, slice 07;
// IMPLEMENTATION-SPEC.md 07.3, 08 E18, 09 M6). What the server will send and
// nothing else: the account and From, every recipient including Bcc, the
// subject, the whole body, each attachment with its size. Empty subject and
// empty body are said here, never filled in. The one tap is Send This Message,
// bound to the hash the server computed over exactly this; Edit goes back and
// the approval dies with the edit. A review lives five minutes; after that the
// tap is Review Again. Shut while offline; nothing is queued.

import SwipeAway from "../shared/SwipeAway";
import AlertWords from "../shared/AlertWords";
import { useState } from "react";
import PageHeader from "../shared/PageHeader";
import { LineGlyph } from "../shared/lineIcons";
import { Image as ImageGlyph } from "../shared/icons";
import type { FileStore } from "../files/FileStore";
import { useFileUrl } from "../files/useFileUrl";
import { lineFor, type CommandFailure } from "../substrate/commands/errors";
import {
  APPROVAL_SCOPE, ATTACHMENTS_LABEL, BCC_LABEL, CC_LABEL, EDIT_MESSAGE, EMPTY_BODY_WARN, EMPTY_SUBJECT_WARN, FROM_LABEL, NOT_SENT_YET, OFFLINE_SEND, REVIEW_AGAIN, REVIEW_EXPIRED,
  REVIEW_TITLE, SENDING_LINE, SEND_THIS, HOLD_FIRST_USE, HOLD_WINDOW, SUBJECT_LABEL, TO_LABEL, COMPOSE_TITLE, SIG_PICTURE_ROW,
} from "./copy";
import { sizeLine } from "./format";
import EmailFacts from "./EmailFacts";
import { reviewExpired, type Review } from "./drafts";
import { signatureBodyHtml } from "./signature";

/** Read once per review screen, so the line does not flip from the long form to the short one while it is on screen. */
function holdNoteOnce(): string {
  try {
    if (localStorage.getItem("jarvis.email.holdSeen") === "1") return HOLD_WINDOW;
    localStorage.setItem("jarvis.email.holdSeen", "1");
  } catch { /* storage blocked: say the full promise every time rather than hide it */ }
  return HOLD_FIRST_USE;
}

export default function SendReviewScreen({ review, offline, now, sending, failure, hold, fileStore, onEdit, onSend, onReviewAgain }: {
  review: Review;
  offline: boolean;
  now: () => Date;
  sending: boolean;
  /** The last tap's refusal, shown on this screen with the draft intact. */
  failure: CommandFailure | null;
  /** Email v1: the 30-second hold is on. Said above Send: the full promise the first time, the short reminder after. */
  hold?: boolean;
  /** Where the signature picture is kept, to draw the picture this message carries. */
  fileStore?: FileStore | null;
  onEdit: () => void;
  onSend: () => void;
  onReviewAgain: () => void;
}) {
  const [holdNote] = useState<string | null>(() => (hold ? holdNoteOnce() : null));
  const e = review.exact;
  // The server put the picture in the snapshot only while the draft ends with the signature's untouched block: what is drawn is what is sent.
  // The sender draws the picture only when the words still end with exactly that signature's lines (signatureBodyHtml says so), so
  // this screen does too: it never promises a picture the message will not carry.
  const sig = e.signature && signatureBodyHtml(e.body_text, e.signature.fields) !== null ? e.signature : null;
  const sigPictureUrl = useFileUrl(fileStore ?? null, sig?.image.storage_id);
  const expired = reviewExpired(review.review.expires_at, now());
  const refusedForGood = failure && (failure.code === "REVIEW_CHANGED" || failure.code === "APPROVAL_EXPIRED" || failure.code === "DRAFT_SENT" || failure.code === "NOT_FOUND");
  // One tap on this screen: Send while the review stands, Review Again once it cannot be used.
  const again = expired || !!refusedForGood;
  return (
    <div className="screen ruled email-review">
      <PageHeader title={REVIEW_TITLE} lead="Read it once more, and nothing goes until you say so." back={COMPOSE_TITLE} onBack={onEdit} />
      <div className="pad-x">
        <div className="card email-review-card">
          <div><span className="email-badge">{NOT_SENT_YET}</span></div>
          <dl className="email-review-facts">
            <dt>{FROM_LABEL}</dt><dd>{e.from_identity}</dd>
            <dt>{TO_LABEL}</dt><dd>{e.to.join(", ")}</dd>
            {e.cc.length > 0 && <><dt>{CC_LABEL}</dt><dd>{e.cc.join(", ")}</dd></>}
            {e.bcc.length > 0 && <><dt>{BCC_LABEL}</dt><dd>{e.bcc.join(", ")}</dd></>}
            <dt>{SUBJECT_LABEL}</dt><dd>{e.subject.trim() ? e.subject : <span className="email-warn-word">{EMPTY_SUBJECT_WARN}</span>}</dd>
          </dl>
          <div className="email-review-body">{e.body_text.trim() ? e.body_text : <span className="email-warn-word">{EMPTY_BODY_WARN}</span>}</div>
          {sig && (
            <div className="email-review-sig">
              <div className="eyebrow email-eyebrow">{SIG_PICTURE_ROW}</div>
              <span className="sig-pic">{sigPictureUrl ? <img className="sig-pic-img" src={sigPictureUrl} alt="" /> : <ImageGlyph className="ic" />}</span>
            </div>
          )}
          {e.attachments.length > 0 && (
            <div className="email-review-attachments">
              <div className="eyebrow email-eyebrow">{ATTACHMENTS_LABEL}</div>
              {/* 2026-10-05: the file's name is the title and its size the one fact, in white: two greys side by side were the old line. */}
              {e.attachments.map((a) => <div key={a.storage_id}><div className="conn-name truncate">{a.filename}</div><EmailFacts facts={[{ text: sizeLine(a.size_bytes), strong: true }]} /></div>)}
            </div>
          )}
        </div>
      </div>
      <div className="email-note quiet"><span>{APPROVAL_SCOPE}</span></div>
      {holdNote && <div className="email-note quiet"><span>{holdNote}</span></div>}
      {expired && <div className="email-note"><LineGlyph name="warning" /><span>{REVIEW_EXPIRED}</span></div>}
      {failure && <div className="pad-x"><div className="input-error" role="alert">{lineFor(failure)}</div></div>}
      {offline && <SwipeAway id="offline" label={OFFLINE_SEND} className="email-note quiet"><LineGlyph name="cloud" /><AlertWords text={OFFLINE_SEND} /></SwipeAway>}
      <div className="email-sheet-acts email-compose-acts">
        <button className="btn btn-primary" onClick={again ? onReviewAgain : onSend} disabled={offline || (!again && sending)}>{again ? REVIEW_AGAIN : sending ? SENDING_LINE : SEND_THIS}</button>
        <button className="quiet-action" onClick={onEdit} disabled={sending}>{EDIT_MESSAGE}</button>
      </div>
      <div className="screen-foot" />
    </div>
  );
}
