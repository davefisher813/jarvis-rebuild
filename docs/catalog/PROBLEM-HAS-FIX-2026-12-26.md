# Every problem carries its fix (26 December 2026)

Dave, with a picture of his Needs You page: "We should have action buttons for problems when we can do it. Like when you say my email's
not loading, can I click a button and connect it or something. Just don't give me problems without solutions all day."

PRODUCT.md, DESIGN.md and SECURITY.md do not exist in the repo. This was worked from CLAUDE.md and the catalog records.

## What was on his screen

1. "Mail Not Updating · his address" with a warning mark and nothing to tap.
2. Seven rows that said only "A Reminder" and "Claude".
3. "Eight things need you" above a line that said "Your Assistants Flagged 9 Things".

## Why

1. The connection table said Reconnect was "offered only for a confirmed auth loss". Every other state drew a line with no verb. The words
   were a door to Connections and nothing else.
2. A flagged row looked its name up among today's tasks only. A reminder is never one of today's tasks, so its name was never found and the
   row fell back to the kind's bare word. The right side printed which assistant flagged it, the same name on every row.
3. The page counted the one line for everything flagged as one thing, while the line printed how many it held.

A fourth fault was found by walking the page: with nothing waiting but flagged things, the page drew the list in one place, a fresh copy
said "nothing" before its reads came back, the page moved the list, and the two copies took turns. 483 reads of the intake in about ten
seconds on a stand-in. A copy now says nothing about the count until it has read.

## The rule, as built

| Where | Problem | What it carries |
|---|---|---|
| Needs You, Full Day | Mail Not Updating | Reconnect: the Gmail reconnect for that address, then the mailbox read now |
| | Gmail Needs Reconnecting, Can't Read Mail | Reconnect |
| | Temporarily Limited, Service Unavailable, an open incident with no reconnect | Try Now: the mailbox read now |
| | Offline, Status Unconfirmed | Check Again |
| | Couldn't Move Yesterday's Tasks | Retry (as before) |
| | Trouble he swiped away, waiting as a line | The same fix, named at the right of the line |
| Email | The headline, for every state it states | Reconnect or Retry Sync (two states had none) |
| | A banner with no reconnect | Try Now |
| | Didn't Refresh · address | Retry |
| Anywhere | A failure toast with no fix of its own | Hand It to the Team |
| Anywhere | A fix that was tapped and did not work | Hand It to the Team (Try Again where there is no team) |

- Reconnect is one tap on the line. With a sign-in that is still good it opens no window; Google's window opens only when the sign-in is
  really gone, and it is prepared while the line is on the screen so a strict phone lets it open.
- Hand It to the Team posts the problem's own words, where it was shown and the build to the Room. The same problem twice in a day is one
  message. It sends nothing of his records, grants nothing, and says in its own text that it is not his approval of a change.
- A problem line cannot be built without a verb: `Problem.action` is required, and the bench cannot draw one without it either.

## Flagged rows

A row is the record's own name, then what the assistant said if it said anything, with the kind at the right ("Reminder"). Who flagged it
is added only when more than one assistant did. Names are read from every task and reminder, the calendar and the Waiting list. A flagged
record that has since been deleted is not drawn and not counted, but only once the lists have really been read. The one line on the page
names the first two and how many more.

## Proof

`node tools/speech/problems.mjs`, the real app at 430, a stand-in account, stand-ins for the mail server, Google and the Room:

| Check | Result |
|---|---|
| Menu mark, page sentence, flagged line | 9, "Nine things need you", "Your Assistants Flagged 9 Things" |
| Flagged rows | nine reminders by name, no row saying "A Reminder" |
| Reconnect on Mail Not Updating | one mailbox read, status asked again, "Mail Updated", the line gone |
| The mailbox still will not read | "Mail Still Not Updating" with Hand It to the Team; one post to the Room with the problem attached |
| Page errors | none |

Tests: `connections/connectionFix.test.tsx`, `shared/handOff.test.tsx`, `today/NeedsRaised.test.tsx`, `today/ProblemRow.test.tsx`,
`email/statusHeadline.test.ts`, and the alerts bench in a real browser (`laws/alertLine.test.ts`).

## Found on the way, not fixed here

When Google refuses a token the app has just been given, the mail refresh and the calendar import each ask the sign-in server again and
start over, and the new token starts them again. Seen in the walk only because the stand-in's token is not a real one: up to 63 asks in one
open. On a phone it needs Google to refuse a fresh token, which may be rare, but nothing bounds it. The callers are `runRefresh` (the
inbox list) and `importCalendar`. It is in the mail seat's code and was not changed in this pass; it is reported in the Room. The tap
this pass adds is made ready once per address, then at most every half minute, so it is no part of it.

## Not proven, and not done

- Chromium, not his iPhone. Not his real mailbox, not the real Google window, not his real Room.
- WHY his mail stopped updating is not found here. The button reads the mailbox now; if the server cannot read it, the tap says so and hands
  it on. The server side of mail is another seat's work in progress.
- About 150 failure toasts in the app carry no fix of their own. They now get Hand It to the Team from the toast itself; they were not each
  rewritten to carry a more exact fix.
- Chat's own failure lines: done later the same day. A failure only the people who keep the app running can mend (the provider account
  out of credit or at its limit, a refused key or model, a request turned down, a build with no AI behind it) carries Hand It to the Team
  under it, beside where Try Again stands for the kind a second try can fix (`chat/failureWords.ts` `teamCanFix`, `ChatFlow.failure.test.tsx`).
  His own spending limit and his own AI switch carry neither: their words say where he moves them.
  **Changed the next day, when the chat was rebuilt** (`CHAT-REBUILD-2026-12-26.md`): his order was "no 'try again' dead ends". What only the
  team can mend goes to them by itself, his words and all, and says so; what a second try can mend is held and goes again by itself. The
  walk is `tools/speech/chatRebuild.mjs`. What stood here on the 26th:
  Walked in the real app at 430 (a stand-in model and Room): out of credit shows the button and no Try
  Again, the tap posts the problem's words once and none of his, the button goes; a busy provider shows Try Again and nothing to hand over.
