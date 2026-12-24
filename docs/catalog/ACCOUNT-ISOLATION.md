# Two accounts on one phone

10/10 item 29. Astra: "Keep account data isolated in drafts, caches, files, search and logs ... Use two accounts and two clients.
Attempt cross-access through every channel. Zero leaks."

Audited 24 December 2026: every key the app keeps on the phone (about 130), the app's memory between sign-ins, and the file store.
The server side (row security, the gateway's owner from the token) was proven before and is not this record: `tests/keydoor.sh`,
`tests/hub.sh`, `substrate/gateway/tierMatrix.test.ts`.

## What was wrong, and is fixed

| What | What the next account would have got | Fix |
| --- | --- | --- |
| 21 draft stores (`shared/draftStore.ts`): New Task, the capture box, a transaction, a note | The last person's unsaved words, already in the form | Kept per account (`setDraftOwner`); sign-out removes any that no account owns |
| Held and scheduled mail (`jarvis.mail.outbox.v1`, `jarvis.today.outbox.v1`) | SENT from the next account's own mailbox, by a pump with no owner check | Set aside under the account that left it (`data/phoneOwner.ts`) |
| Queued health logs, finished workouts, a workout in progress | SAVED into the next account's history | Same |
| Today's drafted plan, activity rows, a pending plan outcome, old corrections and envelopes | Folded into the next account's day or profile | Same |
| A mail draft, follow-ups, promises read from sent mail, mail searches, senders, his own lifts | Drawn on the next account's screens | Same |
| Patterns, time estimates, booking hours, unsynced settings, a half-made assistant connection | Steered the next account or went up into its profile | Same |
| The last set said by voice (memory) | "Actually six" would have changed the last person's set | Forgotten at sign-out |
| The browser's ping subscription | A signed-out phone kept getting the last person's alerts | Taken off the account's list at sign-out (`signOutWebPush`) |
| Everything else in the app's memory | Whatever a module still held | An account that follows another in the same tab reloads once |

Nothing is deleted. `phoneOwner.arrive` sets the last account's keys aside under its name and puts back the arriving account's
own, so the person who comes back finds their outbox, their workout and their draft as they left them.

## The rule from here

A store that holds a person's words or work carries the account in its own key (`box/keep.ts`, the core write queue and
`data/trash.ts` already do). The list in `data/phoneOwner.ts` is for stores built before that rule. Held by
`data/phoneOwner.test.ts`, `shared/draftStore.test.ts`, `shared/webPush.signOut.test.ts`.

## Found safe

Keyed by account already: the chat box and its files list, the saying and Room outboxes, the send trace, the team, chat tool
cards, mail scan, the power tiers, the write queue, kept versions, the trash. Checked inside the value: connection incidents, the
record a chat is about, reply needs. Ids, counts and device preferences hold nothing of a person's.

## Not proven

- Two real accounts on two real phones against the live server. This was read and tested in code and in a browser. A live run
  needs two controlled test accounts, which are Alfred's to make.
- The attached-file store (`haigen-box/files` in IndexedDB) is not cleared at sign-out. Its entries are reachable only by ids held
  in the per-account lists, so no screen draws another account's file, but the bytes stay on the phone.
- Whether the live build has `email_intake_v1` on was not read. The legacy mail stores matter only while it is off; they are set
  aside either way.

## Restore

`BackupService.importBundle` adds and never overwrites: a record the account already holds is left as it is, the same file twice
writes nothing the second time, and a failed import rolls back. New on 24 December: a record in the file that he deleted since,
and that the Trash still holds, stays in the Trash, and the page says how many were left there. An unread Trash stops the import.
A restore writes records only. It sends no mail and calls nothing outside. Held by `backup/restoreDeleted.test.ts`.

Not covered: the Trash keeps seven kinds for thirty days (tasks, events, projects, goals, bills, people, decisions). A note or a
health log deleted after the backup, or anything deleted more than thirty days ago, does come back on a restore. Closing that
needs a record of deletions on the server, which is a migration.
