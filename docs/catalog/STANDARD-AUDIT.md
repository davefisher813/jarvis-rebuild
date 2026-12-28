# The standard audit

Dave's order, 22 December 2026, through Alfred: "Done now means it passed the standard audit, not just the tests." "Standard things get built
without asking Dave. He gets asked only about taste, his picks, and his calls." "A short list is a failed list."

Run it on the real app at 390 by 844, light and dark, on every new build, before anyone calls that build done. Walk each line on every screen it
could apply to. A miss that is standard is built. A miss that is taste goes to him as a render. A new pattern met in the wild joins the list.

Where one of his own rulings and a standard disagree, his ruling wins and the line is not a gap: a delete always asks first; the day card moves
at all times; on a phone Return is a new line; a failure notice stays until it is closed.

## The list, and the app each one is learned from

### Dismissal and undo
1. Swipe a notice away: iOS Notification Center
2. Undo after an action: Gmail
3. Undo send: Gmail
4. Recently Deleted: Apple Photos
5. Drag a sheet down to close: Apple Maps
6. Warn before losing typed work: Apple Mail

### Lists

7. Swipe row actions: Apple Mail
8. Hold for a menu: iMessage
9. Pull to refresh: Apple Mail
10. Multi-select: Apple Photos
11. Drag to reorder: Todoist
12. Load more as you scroll: Instagram
13. Tap the status bar to go to the top: Safari

### Loading

14. Skeletons in the page's shape: Facebook
15. Show the change before the server answers: iMessage
16. Show saved content first, refresh behind: Gmail
17. Buttons cannot fire twice: Stripe Checkout

### Errors

18. Failed send stays, with a retry: iMessage
19. Error under the field: Stripe Checkout
20. Say the cause and next step: Slack

### Empty states

21. Explain and offer the first action: Notion
22. No match offers "create it": Notion

### Forms and keyboard

23. The right keypad per field: Apple Contacts
24. Password autofill: Safari
25. The keyboard never covers the field: iMessage
26. Drafts kept in place: iMessage
27. Plain-word dates: Todoist

### Navigation and back

28. Edge swipe back: Apple Settings
29. Scroll place kept: Safari
30. One clear back and title: Apple Settings
31. Drawer follows the finger: ChatGPT
32. Links open the exact item: Slack

### Motion

33. Motion you can interrupt: iOS Home Screen
34. Reduce Motion respected: iOS
35. Light haptic on completion: Apple Reminders

### Text and touch

36. 44pt targets: Apple's own guideline, seen in Settings
37. Larger text reflows: Apple Mail
38. Links and phone numbers detected: iMessage

### Time and data truth

39. "Today" and "Yesterday", not raw dates: Apple Mail
40. Last updated time: Apple Mail
41. Same number on every screen: Apple Health
42. Time zone aware events: Google Calendar

### Notifications and badges

43. Badge equals what is waiting: Apple Mail
44. Act from the alert: iMessage
45. Snooze: Gmail

### Settings

46. Changes apply at once: Apple Settings
47. Search settings: Apple Settings

### Search

48. Results while typing: Spotlight
49. Recent searches: Google Maps
50. Matches highlighted: Slack

### Accessibility

51. Every control named: Apple Settings
52. New messages announced: iMessage
53. Never colour alone: Apple Calendar

### Offline

54. Opens and edits offline: Apple Notes
55. Queued work visible: WhatsApp

### Chat and AI

56. Streaming answers: ChatGPT
57. Stop: ChatGPT
58. Copy, edit, regenerate: ChatGPT
59. Jump to latest: WhatsApp
60. Search past chats: Claude
61. Sources you can open: Perplexity

## The first audit, build 0413597b, and where each gap stands

| Gap | State |
|---|---|
| A thinking mark at once; Stop; copy, edit, try again; tappable links; a held reading place and the way to the latest | Built 23 December |
| A held row fired what was under the finger | Built 23 December |
| Sheets drag down to close; swipe back from the left edge; the sidebar swipes closed | Built 23 December |
| The chat lost its place when he came back from a page | Built 23 December |
| Pages never opened went blank with no signal | Built 23 December: every page is fetched once the app is quiet, and three builds are kept (it kept less than one) |
| Search showed nothing while typing, needed the exact phrase and forgave no slip | Built 23 December |
| The two agents' conversations were three taps deep | Built 23 December: HAiGEN and Your Agents on the main screen |
| Switches that did nothing; raw dates in Related Records; the third starter line cut off; two lists of accounts with one name | Built 23 December |
| The link box in a note was the browser's own | Built 23 December |
| Answers arriving word by word | Closed, 27 December 2026: shown a whole sentence at a time, each checked for a false "done" before it is shown |
| The browser's own Back leaves the app | Built with the redesign, 23 December (`shared/useBrowserBack.ts`) |
| Pull to refresh outside Email; row swipes on Schedule and Contacts | Built with the redesign, 23 December |
| Two back buttons under Brain and Settings; the mark on a Needs You row looks ticked | Built with the redesign: one back, and the task mark is a list |
| Pause on the day card is 26 points | Gone from the day as it opens: plain lines have no Pause. The frozen guide keeps its own |

## The sweep of 27 December 2026 (Alfred's order of 26 December: the audit as one job, with one owner)

Three lists from the Room on 23 December were never owned by a builder as one job: Duet's 50 standard items, Dot's state matrix and
harm-first ranking, and Duet's first ranked list of 15. This is all three, run against the build of this commit. PRODUCT.md, DESIGN.md
and SECURITY.md are not in the repository (looked for at the root, in `docs/` and in `git ls-files`), so the sweep was run from
CLAUDE.md and the catalog records.

**How it was checked.** The route walk (`tools/route-states.mjs`): 53 routes, 8 passes, a fresh account and a seeded one, 848 renders,
no findings after the fixes below; its planted case caught on all 16 of its renders. Eleven recorded journeys in the real app at 390.
The stand-in walks at 430 (`tools/speech/*.mjs`). The full test suite. **What it is not:** a signed-in iPhone. The live site cannot be
signed into from a code seat, so Dot's evidence standard ("signed-in phone screenshot or video, fixture id, database diff for writes")
is NOT met by this sweep for any item. Every "held" below means held in Chromium or in a test, and says which.

### Duet's 50

| # | Item | State on 27 December | Held by |
|---|---|---|---|
| 1 | Edge swipe goes back | Built 23 Dec | `shared/useTouchMoves.ts` and its test; off in a browser tab, where the edge is the browser's |
| 2 | Back keeps the scroll spot and half-typed words | Built 23 and 24 Dec | the shell's kept places (`AppShell`), `box/keep.ts`, `shared/draftStore.ts` |
| 3 | Tap the top to jump to the top | **Built in this sweep** | `shell/TopBar.tsx` `toTop`, `shell/TopBar.toTop.test.tsx`. The bar's blank ground only; iOS's own status-bar tap is not reachable from a web app |
| 4 | Tapping the page you are on goes to its top | **Built in this sweep** | `shell/Sidebar.tsx` `again`, `shell/menuOpens.test.tsx`. Never the conversation: its top is its oldest message |
| 5 | A notification opens the exact thing | Built, not proven on a phone | `public/sw.js` `notificationclick`, `push/usePhonePings.ts`. No ping has been proven to land on his phone (`PING-STATE.md`) |
| 6 | Reopen after an hour where you left off | **Not built: conflicts with a settled pick** | The redesign of 23 Dec: "The app opens on the conversation." A draft and a chat's place are kept; the page is not |
| 7 | Taps of 44 points | **Three fixed in this sweep** | the walk's `small-tap`, by his ladder (20 Sept 2026: chips 28, capsules 34). Reminder ticks 40 to 44, Try Again on Assistants 40 to 44, a folded head now says its line takes the tap |
| 8 | Swipe a row | Built | row actions (5 Oct), Schedule and Contacts (23 Dec) |
| 9 | Press and hold | Built | `shared/RowActionSheet.tsx`; a held row no longer fires what is under the finger (23 Dec) |
| 10 | Every tap responds at once | Measured in Chromium only | `CLICK-TIMINGS-2026-12-26.md`. Not measured on his phone |
| 11 | A double tap never acts twice | Held | journey NO DUPLICATE; the Room's `room_post_once` (0090) |
| 12 | Main actions in thumb reach | As his form has it | the box is at the foot; Menu, Quick Capture and New Chat are in the bar by his own orders (22 and 24 Dec). Not moved |
| 13 | The keyboard never covers what he types | Held in tests, not on a phone | `html.kb-up`, `laws/topBarSharp.test.ts`, `ChatFlow.typing.test.tsx`. Chromium has no iOS keyboard |
| 14 | The right keyboard for each field | Held by reading the code | 43 number fields carry `inputMode`, and email, phone, link and search fields carry their type. No walk checks a new field |
| 15 | A draft survives closing | Held | journey INTERRUPTED; `box/keep.ts` |
| 16 | "Tomorrow at 5" understood anywhere | Held | `chat/readLine.ts`, `paste/whenItSays.test.ts`, the casual language corpus |
| 17 | Dictation can be corrected before it saves | Held | speech lands in the draft and never saves or sends (`SPEECH-2026-12-26.md`) |
| 18 | Copy on every message | Built 23 Dec | `chat/ChatMessageRow.tsx` |
| 19 | Stop an answer, edit and resend | Built 23 Dec | same |
| 20 | Undo beats "Are you sure?" | Held | receipts with Undo; a card only where his tiers say so (`POWER-MATRIX.md`) |
| 21 | A trash you can find | Built | `data/trash.ts`, 30 days; Trash is found by the menu's search. It is not a line of its own in the menu |
| 22 | Errors say what happened, what was kept, what to do | Held | `chat/failureWords.ts`; every problem carries its fix (`PROBLEM-HAS-FIX-2026-12-26.md`) |
| 23 | A failed send keeps the words, with Try Again | Held | `box/outbox.ts`, `box/owed.ts` |
| 24 | Last known content at once | Held | the phone's own copy first (`data/CachedAdapter.ts`), the service worker |
| 25 | Grey shapes, not a spinner | Mostly | `shared/SkeletonRows.tsx`, `SkeletonScreen.tsx`. Two spinners are left, both on a note template's row while it opens (`notes/screens/Templates.tsx`) |
| 26 | Works with no signal | Held | the walk's offline pass (53 routes), journey OFFLINE |
| 27 | "Updated 4 min ago" | Held | `shared/freshness.ts`: a source past its limit says as of when |
| 28 | Pull to refresh | Built 23 Dec | `shared/useTouchMoves.ts`; Email keeps its own (`email/usePull.ts`) |
| 29 | One search that forgives typos | Built 23 Dec | `search/find.ts` |
| 30 | Recent searches, results as you type | Built | `search/recent.ts`, the sidebar |
| 31 | No results offers a next step | Built | "No Match in Your Things", then Ask HAiGEN About it |
| 32 | Nothing moves while you read | Held | the walk's `moves` on the Reduce Motion pass; TV Guide Scroll starts off; typing moves nothing. The frozen guide, turned on, moves by his own word |
| 33 | No notice twice; swiped means gone | Held | `laws/swipeAway.test.ts`; the handover is said once a day per lead |
| 34 | A badge counts one named thing | Held | `shell/shelfCount.ts`; counts on one screen agree (26 Dec) |
| 35 | Quiet hours | Built, reaches the server's ping | 0096, `push/quietRule.ts` |
| 36 | Alerts off by kind | Built | `shared/alertRules.ts`, seven kinds |
| 37 | Sharp text, nothing cut under a bar | Held | `tools/bar-gate.mjs`, `laws/topBarSharp.test.ts`, the walk's `last-row` and `cut-label` |
| 38 | Empty pages say what goes there | Held | the walk's fresh account, 424 renders; an empty section is not drawn and an area ends in "Add to ..." |
| 39 | Dark and light both finished | Held for what a walk can see | the dark pass and `light-in-dark`; contrast by `laws/warmPalette` |
| 40 | Bigger text does not break | Held | the large text pass, 1.4 |
| 41 | VoiceOver reads every button | Names held, VoiceOver itself not run | the walk's `unnamed` and `colour-only`. Reading order on a real phone is not proven |
| 42 | Reduce Motion | Held | the Reduce Motion pass |
| 43 | The same thing looks the same | Held | `laws/signedLook.test.ts`, `tools/catalog-gate.mjs` |
| 44 | Dates, times and zones right | Held | `schedule/reality.ts` (real instants), `ai/clock.ts` |
| 45 | A change on another device in seconds | **Not proven** | `data/realtimeSync.ts` is the path. Two signed-in devices cannot be run from here |
| 46 | A setting takes effect at once | Not checked as one item | each setting has its own test; no sweep of every switch was run |
| 47 | Permissions asked when needed, with the reason | Held | the mic opens on the first touch of its button; alerts are asked from his tap in Needs You, never on open |
| 48 | Export | Built 26 Dec | `backup/takeData.ts`, one tap, one readable file |
| 49 | First open explains itself in under a minute | Held | `chat/firstWin.ts`, journey ALLOWED |
| 50 | Usable in under two seconds | Measured on the live build | `RELEASE-NUMBERS.md`: usable at 606 ms on a first visit and 252 ms on a return (middle of 30), measured to the sign-in page from a data centre, not signed in and not his phone |

### Dot's state matrix, by state

| State | Reached by | Not reached |
|---|---|---|
| Fresh and empty | the walk, fresh account, every route | |
| Cached or stale, with its time | `shared/freshness.ts` and its tests | no walk shows a stale source |
| Loading | tests by name, thinly (`STATE-COVERAGE.md`, last table) | geometry of a loading page |
| Success, partial | journeys; receipts say "saved in part" when a step will not go back | |
| Offline | the walk's offline pass; journey OFFLINE | |
| Error, retried without a duplicate | `box/outbox.ts` (one key per send), `ai/again.ts`, journeys | on the live server |
| Permission denied | tests ("Alerts Are Blocked", the mic refused) | a real iOS refusal |
| Signed out | measured by hand at 430 and 1280 on 27 Dec | not in the walk |
| Large text, dark and light, Reduce Motion, smallest phone, rotated | the walk, one pass each | |
| VoiceOver | names only | the reader itself |
| Keyboard up | tests of `html.kb-up` | a real keyboard |
| Long content | the walk, seeded account | |
| Rapid taps, back | journey NO DUPLICATE, `shared/useBrowserBack.ts` | |
| Cross-device edits | `data/keptVersions.ts` and its tests | two real devices |
| Every list: missing is not zero | `balanceUnknown`, `search/coverage.ts`, "a failed read is never an empty list" | no walk plants a failed read on every list |
| Every write: pending, confirmed, failed, unknown; a durable receipt; Undo | the chat's own lines, `proofOf`, `stillAs`, the outbox | a database diff: the live database cannot be read from a code seat |

### Dot's harm-first ranking of what this sweep found

- **P0 (false saves or deletes, lost or doubled writes, wrong dates or sources, stale approvals): none found.** What holds the line is
  in the journeys (DENIED, MALICIOUS, NO DUPLICATE, HELD), `proofOf` and `stillAs`, the five-minute one-use proposal, the locked
  calendar card, and the restore that asks the delete record. None of it was proven against the live database in this sweep.
- **P1 (blocked work with no next step, unreadable or cut content, shared-device loss): one, still open.** The emailed sign-in link
  carries no code to type (Duet's 15, item 7): a link opened in another browser strands him. It is Duet's build, on Dave's yes of
  25 December (Room, 12:11 AM): the code box is on the branch `claude/sign-in-code-2026-12-25`, not on main, and it waits on one line
  in the Supabase sign-in email, which is Alfred's admin step. Not touched here.
- **P2 (confusing controls, drift): five, all built in this sweep.** Three small taps, tap-the-top, and the page's own line going to
  its top.

### Duet's first ranked list of 15 (build 0413597), where each stands

1 afternoon times in Quick Capture: closed (`paste/whenItSays.test.ts`). 2 the booking link's splash: closed. 3 the note on web
reminders: closed (`shared/WebAlertNote.tsx`). 4 forgiving search: built 23 Dec. 5 the browser's Back: built. 6 the thinking mark, Stop
and a time limit: built. **7 the emailed sign-in link with no code to type: still open** (above). 8 Copy and edit-resend: built. 9
Support, Privacy and Terms say HAiGEN: closed. 10 and 11: closed. 12 pull to refresh: built. 13 the Welcome button's width on a
computer: closed, measured 400 wide at 1280. 14 the Terms back button against the top edge: closed in Chromium (86 by 44, 12 from the
top, at 1280 and 430); his phone's safe area was not measured. 15 capitals: closed ("Create a New Account").

### Still open after this sweep, with the reason

- Answers arriving word by word (the first audit): closed on 27 December 2026. Each sentence is checked for a false "done" before it is shown.
- Item 6, reopen where he left off: his redesign says the app opens on the conversation.
- Item 7 of the 15, the sign-in code: Duet's branch, not on main, waiting on the email template (an admin step).
- Items 5, 10, 13, 41, 45 and Dot's evidence standard: need his phone, signed in, or two devices.
- Pages and sheets inside a place are still not walked (`STATE-COVERAGE.md`).
