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
