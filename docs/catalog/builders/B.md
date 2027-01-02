# Builder B: M076, fine:96, M090, M050

Written 2 January 2027 (UTC), on main `63d54963`. Nothing here is proven on a phone, on the live site, against the live database or
against the live model. Everything under `jarvis-app/src/chat/` is main's own, byte for byte: what the chat owes these four is in
"Handed to the chat brain seat" at the foot.

## 1. Built, per item

### M076: the alternative on an approval

What he sees: an assistant's request on the Hub (`hub/RequestSheet.tsx`) says, on one plain line right under its why,
"Otherwise: ..." with what the assistant will do instead if he says no. Only when the assistant gave one. Approve and Decline do exactly
what they did; the line is words for him and is never run.

- `jarvis-core/supabase/migrations/0108_request_alternative.sql`, rollback `rollback/0108_request_alternative_down.sql`: one optional
  column on `work_request` (1 to 500 characters), 0076's `continuity_request` and `jarvis_request_json` set aside and wrapped (the 0086
  pattern). The alternative sits beside `reason`, outside the payload's hash; it is written once, in the asking call; a replay of the same
  request id answers with the first words; a non-string or an over-long one is refused `INVALID_PAYLOAD` before anything is saved.
- `substrate/gateway/protocol.ts` (`alternative: text(500)`, optional), `handler.ts` (passes it on, trimmed), `mcp.ts` (the tool's
  description; the MCP schema is derived from the protocol).
- `hub/RequestSheet.tsx` (`REQUEST_WORDS.otherwise`, `alternativeOf`), `hub/hubClient.ts` (`WorkRequest.alternative`).
- `docs/catalog/AGENT-GUIDE.md`: the `request` line.
- Until 0108 is run: the gateway sends the extra key, 0076 ignores it, the request is saved as before, no line is drawn. Proven
  (`tests/requestalternative.sh`, "before 0108").

### fine:96: one private item, one time, on his yes

What he sees: an AI action he taps on ONE record that sits in a private area first opens the app's own two-answer sheet: "In a Private
Area · Sends This One Item to the AI, This One Time", Cancel (holds the focus) and Send This Once. Nothing is sent before the yes. The
yes is for that one action; the next tap asks again; the area stays private. Cancel says nothing failed ("Not Sent · Nothing Was
Changed" only where the page had already said it was working).

- The one gate: `ai/sendOnce.ts` (`sendThisOnce`, `keptFromAI`), drawn once by the shell: `ai/SendOnceHost.tsx` in `shell/AppShell.tsx`,
  with `shared/RowActionSheet` (no new sheet, no new style). It writes to no store. With no shell on the screen, or a question already
  up, the answer is no.
- Through it, outside `src/chat/`: Break It Down (`tasks/taskMoves.ts`; Tasks and Today say "Not Sent · Nothing Was Changed"), First
  Step on a task (`tasks/TasksFlow.tsx`, the task and the project it is under), First Step on a project, both doors
  (`bigger/BiggerPictureFlow.tsx`, the project and its goal), every note action (`notes/aiActions.ts`; `NoteEditor` closes the ask quietly
  on `NotSent`), a draft to a contact (`people/MessageDraftSheet.tsx`, the contact and the record the words came from, `of`), Check In
  (`people/PeopleFlow.tsx`), the nudge (`brain/CategoryDetail.tsx`), and "Ask HAiGEN About This" (`core/RecordSheet.tsx`, `RecordView.of`
  set for a task, an event and a contact in `core/recordViews.tsx`).
- Never asked, never read: what the app finds in a note behind the editor (`notes/jarvisFound.ts`) skips a private note.
- The law: `laws/sendOnce.test.ts`. Every file outside the conversation that calls the AI client is on its roster as one-record (each
  call must follow the gate), never-asked, or not-one-record with its reason; a new caller on neither list fails; a planted ungated call
  is caught. Workout notes are untouched: nothing in `gym/` asks the gate, and `laws/workoutNotes.test.tsx` still holds.

### M090: Missed on a program of several weeks

What he sees: the same one Missed line on Health, now also for a program of several weeks. Nothing on the workout pages moved.

- The rule, in one sentence: the week he is in is the week holding the day of his newest workout from that program while that workout
  is in this calendar week, and the week after it (first again after the last) once a new calendar week has begun; a program never
  trained from has no week, and so no Missed.
- `gym/pins.ts`: `programWeekNow`, and `missedDays` reads it. Several weeks: only this calendar week's days before today, pinned
  (Monday = 0, `todayDow`), not trained. One week: exactly as before.
- Main's gym changes of 30 and 31 December did not touch `pins.ts`, `nextDay.ts` or `brain/HealthBody.tsx`; nothing to re-fit.

### M050: a restore brings its links back

Main did not restore links (its `TrashService.restore` put the record back and nothing else), so this was RE-FIT on main's reworked
Trash, not dropped. Main's sample rule (`isSample`), its new kinds and its row target are kept as main wrote them.

What he sees: Restore in the Trash, and Undo on a delete's toast, put back the links the delete took off other records, each only where
the other record is still there and the field is still empty, and the receipt counts them: "Contact Restored · 1 Link Restored",
"Project Restored · 2 Links Restored · 1 Was Changed Since", "... 1 Was Deleted Since", "... 1 Could Not Be Saved". No links, the
receipt is what it was.

- `data/trash.ts`: `TrashEntry.links`, `cleared`, `putLinksBack`, `linksBackWords`, `restore` returns the counts. The fields written
  are the records' own JSONB fields, never `item_link`. An old Trash copy (no `links`) restores as before.
- Who says what was cleared: `projects/unfile.ts` (a task's project), `life/unfileGoal.ts` (a project's goal), `people/unfile.ts` (a
  task's person, a decision's link), `decisions/DecisionService.ts` (`supersededById`), `money/ledger/LedgerService.ts` (`paysBillId`).
- Receipts: `settings/TrashPage.tsx`; Undo in `bigger/BiggerPictureFlow.tsx` and `people/PeopleFlow.tsx`. `data/NotesProvider.tsx`
  tells the pages a record changed.

## 2. Migrations and ops files, in run order

1. `0108_request_alternative.sql` (needs 0076; stops with "0108 stopped, nothing changed. It needs 0076." otherwise; safe to run once;
   rollback beside it). If 0076 or 0094's `continuity_request` is ever run again, run 0108 after it. No ops file.

## 3. New environment variable names

None.

## 4. Could not be built, and what is missing

- **M076 in the chat's own ask and in the model lane**: fenced off. See the foot.
- **M050 for a deleted AREA** (areas joined the Trash on main on 31 December): not built. An area's links are a set on a task
  (`category` plus `extraCategories`) and a list on a contact (`categoryIds`), and "the field is still empty" has no reading for one
  member of a set; it needs a third link shape in `ClearedLink` and a wire in `categories/unfile.ts`. Today: the toast's Undo puts an
  area's filing back whole (main's `refileArea`); a Restore from the Trash brings the area back and not its filing.
- **M050 receipt in the conversation** ("bring back X"): the links DO come back (the chat calls the same `trash.restore`), the chat's
  receipt does not count them. See the foot.
- **fine:96 on Explain for a health insight** (`brain/explainInsight.ts`): not gated. It sends counted numbers, not one record, and
  its card has its own receipt states; with the Health area private and the Health switch on What It Sees open, a tap on Explain still
  sends the evidence rows. Read in code only, not run. It wants a ruling: ask, or no Explain on a private area.
- **fine:96 on mail** (`email/`, `messages/`): a thread carries no area, so nothing asks, even when its sender is a contact in a
  private area.
- **fine:96, a task under a private project** asks on First Step only; Break It Down and the task's reading sheet read the task's own
  area (the project is not in hand there).
- **The walk for M076 and M090**: not walked. The Hub's request card needs the agent layer's server answers, which the stand-in does
  not give; both are held by unit tests.

## 5. Readings I made

- M076: "bounded" is 500 characters, as long as a reason may be. The Room's two-line waiting card is not changed; its tap opens the sheet.
- fine:96: "one item" is a record with its own link to an area (`inPrivateArea`: a category, a contact's areas, the areas a goal
  watches), plus what the call site has in hand (its project, its goal, its contact). A draft sheet asks ONCE while it is open, because
  the late voice and a change of tone write the same message again; that yes lives in the open sheet and goes when it closes. Cancel on
  Check In and the nudge opens no mail at all. The question's words are drawn in the sheet's own small title line, the same place a
  delete's "Delete ..." question stands, so at 430 they are two lines of small capitals: Duet may want them as a sentence instead.
- fine:96, Ask HAiGEN About This: the yes names the record above the box, and it stays named until he takes it off or names another,
  as every named record does. Dropping it after one send is the chat's (foot).
- M090: no start date is stored on a program, and `nextDayFor` gives nothing for several weeks, so the week is read from his workouts.
- M050: "still empty" is undefined, null or "". A field that already holds the same link again is counted as nothing. A write that
  fails is "Could Not Be Saved", never "Changed Since". What was cleared is held in memory for two minutes between the unfiling and the
  delete, so an unfiling whose delete failed is never credited to a later delete.

## 6. Checks run, with counts, and what is not proven

All on the merged tree (main `63d54963` plus this work), 2 January 2027 UTC.

- `npx tsc --noEmit -p .`: clean. `node tools/catalog-gate.mjs`: passes.
- `jarvis-core/supabase/tests/requestalternative.sh` on a local throwaway Postgres: 45 of 45. (`requestnever.sh` 20 and `execution.sh`
  passed on the pre-merge tree and were not run again.)
- Every law and every gateway test (`src/laws`, `src/substrate/gateway`, Chromium for the render laws): 102 files, 1621 tests, all
  pass. That includes `laws.test.ts`, `signedLook.test.ts`, `sheetFields.test.ts`, `sheetCloses.test.ts`, `workoutNotes.test.tsx`,
  `tvGuide.test.ts` and the new `sendOnce.test.ts` (8).
- My tests and the tests beside every file I touched: 40 files, 565 tests, all pass. Mine in that: `ai/sendOnce.test.tsx` 12,
  `data/trashLinks.test.ts` 18, `settings/TrashPage.test.tsx` (2 added), `gym/pins.test.ts` (8 added), `brain/HealthDoors.test.tsx`
  (1 added), `hub/RequestSheet.test.tsx` (2 added), `substrate/gateway/execution.test.ts` and `mcp.test.ts` (1 and 1 assert added).
- The five chat test files that touch a restore or a refile (`src/chat`, found by name: refile, unTrash, reTrash, getBack, bring
  back), run only to see that `data/trash.ts` and the unfile files did not break them: 5 files, 540 tests, all pass.
- Walk `tools/speech/selections.mjs` on this build (the reading sheet's other lines): 9 of 9.
- Walk `tools/speech/buildersB.mjs` at 430, light and dark: 15 of 15 each (the private contact's question, its two answers and their
  height, nothing named before the yes, Cancel, Send This Once, the same tap asking again; a deleted contact's link recorded in the
  Trash copy, and "Contact Restored · 1 Link Restored" with the task pointing at the contact again).
- NOT run: the whole suite, the journeys, the chat battery and corpus (nothing under `src/chat/` is mine). NOT proven: his iPhone, the
  live site, the live database (0108 is not applied), the live model, a real assistant sending an alternative.

## Handed to the chat brain seat

Nothing below is built. Each is the exact file and change.

1. **M076, the alternative on the chat's ask.** `chat/ask.ts`: add `otherwise?: string` to `Ask` (bounded 500, trimmed), a
   `otherwiseLine(words)` that gives `Otherwise: <Title Case words>`, and include it in `askWords`. `chat/asks.ts` `place()`: take
   `otherwise` in `PlaceOpts` and keep it on the ask record. `chat/AskCard.tsx`: an `otherwise` prop drawn as one more
   `.ask-card-why` line under the why, with `data-user-text`. `chat/AskLine.tsx`: pass `otherwiseLine(a.otherwise)`. Whoever places an
   assistant's request as an ask passes `request.alternative` (the Hub reads it with `hub/RequestSheet.tsx` `alternativeOf`).
2. **M076, the model lane.** `chat/tools/` (the registry's proposing tools): left alone on purpose; if a proposal should carry one, it
   is an optional `alternative` string on the tool's input, drawn by the same ask line, never the model's raw words.
3. **fine:96, the chat's own single-record AI calls.** `chat/MessageMenu.tsx` (Translate on one message: `ai.complete` near line 323)
   and any call in `chat/ChatFlow.tsx`, `chat/useElsewhere.ts`, `chat/tools/useChatTools.ts` that sends ONE named record: call
   `await sendThisOnce(recordData)` from `ai/sendOnce.ts` first and stop on false. `laws/sendOnce.test.ts` does not walk `src/chat/`;
   add the chat's files to its roster when they are wired.
4. **fine:96, Ask HAiGEN About This after the yes.** `chat/aboutRecord.ts`: `askAbout` could take `once: true` (the sheet knows:
   `keptFromAI(view.of)`), and the conversation drops the named record after the one send (`clearAbout()`), so the yes is one send and
   not a standing name. Also for the chat to decide: what of a private named record is put in the prompt at all.
5. **M050, the conversation's receipt.** `chat/tools/writeDeps.ts` `unTrash`: `trash.restore(e)` now returns
   `{ back, changed, gone, failed? }`; return it instead of `true`. `chat/tools/carryOut.ts` (near line 288, "bring back"): append
   `linksBackWords(result)` from `data/trash.ts` to the receipt when it is not empty. `chat/tools/writeDeps.ts` `remove` of a person
   deletes without unfiling (`people.remove` alone; a project and a goal are unfiled there already), so a chat delete of a contact
   leaves the old pointers in place and records no links: call `people/unfile.ts` `unfilePerson` first if the chat should match the page.
   The chat's own Undo of a project or goal delete goes through `refileProject` / `refileGoal`, which now put a link back only where
   the other record is still there and its field still empty (M050's one rule); before, they wrote it back unasked.
