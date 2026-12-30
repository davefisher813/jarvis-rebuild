# HAiGEN · Item 2 verification

Work stayed on `astra/perfect-loop-leftovers` from `6c612bb`. This branch has no PRODUCT.md, DESIGN.md or SECURITY.md. The applicable record is Dave’s current order, CLAUDE.md and the dated rulings in this catalog, including [Everything should be easy](EASY-2026-12-28.md), [the E-list](EASY-LIST-2026-12-29.md), [selections](SELECTIONS-2026-12-29.md), [account isolation](ACCOUNT-ISOLATION.md) and [the top bar rule](NO-BLUR-LAW.md).

## Everyday actions

| Change | What passed |
| --- | --- |
| Full Day, `9b8afeb8` | 35 checks in TodayFlow.addTask, TodayPage and oneOpen. All Tasks, Reminders and Schedule sit above the first folding section. All Tasks opens the full list. |
| All Notes, `6fac126a` | 93 checks in seven files. One tap clears the view, area, tag, search and selection, even with no results. The grouping survives a remount. Search All Notes still keeps the words. |
| Reopen, `a641fa44` | 36 checks across the record sheet, Waiting service and chat commitments. Undo restores the saved date, status, note and evidence. It preserves absent fields and later changes to the follow-up date. |
| Last task, `5961a2d5` | 54 checks in six files. A task in All Tasks or Full Day keeps Undo alongside Finish It. Closing a project has its own Undo. It leaves the completed task and any later project rename alone. |
| Empty and populated accounts, `16b98241` | Chromium, 430 pixels wide, light. All 58 checks in `tools/speech/easy.mjs` passed. Six added checks tap the three Full Day destinations after folding a section in both accounts. The walk also exercises adding and completing tasks, waiting, selection, Trash, and achieving and reopening a goal. |

## Browser journeys

The whole recorded suite passed **12 of 12** in 74.80 seconds in Chromium at 390 × 844. The command in jarvis-app was `node_modules/.bin/vitest run src/laws/journeys.test.ts --reporter=verbose`. The initial run stopped at Playwright’s 30-second navigation limit before the first check. The next run reached the same limit at reload. The test now allows 120 seconds for navigation within its existing suite limits. Every interaction deadline and assertion is unchanged.

The run covered saving, finding and changing a task, declining a calendar change, ambiguity, untrusted instructions, double Send, correcting and undoing a set, training recall, offline capture, holding an unanswered card, saving and undoing two events, recovering a draft on reload, and returning after an hour. It used a fresh local account with no live model or microphone.

The separate signed-in `tools/speech/chatRebuild.mjs light 430` walk passed **32 of 32**. It exercised simulated speech, two events and their receipt, mixed actions, history, team replies, offline recovery and a second screen. In the initial 29/32 run the walk read a pending plan before all its rows were written. The final table contained both events and the dentist appointment. The walk now waits for Undo Both and the saved appointment before inspecting those rows. The database, model, speaker and team are local stand-ins. No live account or iPhone was tested.

## Room and pings

The status line always uses `room-update` and adds `room-fresh` on the front. The class law passes unchanged. The Room reads on signals, join and rejoin, return to the foreground and Refresh. A failed read retries once. The phone records a time only after the announced row reaches the screen data. A replay within the last 400 tracked IDs of each kind in that visit counts once.

The 180 focused tests in 14 files passed. The Chromium walk `tools/speech/pingExact.mjs` at 430 passed in light and dark with a local account. It opened an old message, explained a missing message, opened a question and a request, found the right flag on return, and handled a simulated service worker notification tap once. The walk now lets the OS choose a free port after Chromium blocked port 5061.

The [ping record](PING-STATE.md) distinguishes gateway delivery from an answer. No new live HAiGEN wake or phone receipt was available. The only projects visible in Supabase were Bffsa Project and Bridge-app. Neither was used.

On isolated PostgreSQL 17.12, 562 checks passed across nameddoors, roomping, roomdelivery, roomlead, roomlive, doors, knock, wakefanout, wakeheld, ownerping, pingquiet, pingkinds and pingmute. The new round trip in `roomping.sh` used a local named question, the app’s knock worker and gateway, a scripted receiving seat, acknowledgment, and a linked reply. Clock authorization and the external provider were simulated. The report withheld proof after acceptance and after acknowledgment. The linked reply completed it. A separate wrong-seat reply in `nameddoors.sh` earned no proof.
