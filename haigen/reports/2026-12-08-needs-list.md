# HAiGEN builder seat: where the foundation stands, and the needs list

Dec 8, 2026. For Alfred, to route. Branch `claude/vigilant-bohr-p1acb2`, pushed. Nothing is merged to main: merges wait for Dave.

## Where each step stands

| Step | State | What holds it |
| --- | --- | --- |
| Inventory | Done from the code: 427 items, 319 KEEP, 74 REBUILD, 34 RETIRE-CANDIDATE | `haigen/inventory/INVENTORY.md` |
| 1. The Record | 626 entries, every word checked against its source; people and AI rosters | `record/record.law.test.ts` |
| 2. The laws as code | Freedom model, executor, JARVIS's 9 chat tools governed | `laws/*.law.test.ts` |
| 3. The catalog before the pages | 77 rules, 315 pages, every rule accounted for | `catalog/catalog.law.test.ts`, `checks/` |
| 4. The gate | Log on disk, head kept apart, gate runs on its own | `gate/gate.law.test.ts` |
| 5. One page (home) | PARKED until Dave rules The Quiet Brief or The Living Conversation | |
| 6. Corrections become laws | A correction must name a real law added the same day | `record/check.ts` checkCorrections |

All laws pass in CI (the haigen job). The break-the-holds test stays held on Dave's word.

## Needs Dave's ruling

1. **Home concept**: The Quiet Brief or The Living Conversation. Step 5 waits on it.
2. **The retire list**: 34 RETIRE-CANDIDATE items in the inventory. Nothing is thrown away until he rules.
3. **What "You're free" unlocks.** Today's reading: a free AI may read, write and draft without a tap; sends and deletes still ask. JARVIS's own chat law says writes ask. Pinned in a test so any change is a decision.
4. **May any AI delete without his tap?** Until he rules, a delete asks (the tighter choice).
5. **Each AI's freedom setting.** All four (Claude, ChatGPT, Gemini, House AI) are unset, which reads as Never: none can do anything yet.
6. **47 places where JARVIS's code and the catalog disagree** (catalog checks, listed as known debt): 37 in the quality pass (two-stop glows where the catalog says six; red buttons with no text shadow and no pressed dim), 6 in Plan My Day (three choices that exist nowhere in the code; a day-shape feature retired in August without the catalog being amended), 4 in the Notice Law (birthday and mail bands built by hand). Which side is right, each time.
7. **Two catalog sections share the number §AT** (the light-mode flip, and Feedback Style). Kept apart by line; renumbering is his document.

## Needs Alfred

1. **The Oct 10 48-item cross-reference** and the **Nov 16 designs**: not found in the repo or Drive by this seat. The inventory was built without the cross-reference as its starting list.
2. **A signed-in walk of the live app** (rule 8, Alfred's lane). The inventory is from the code; `status` says what the code shows, not what Dave's phone shows.
3. **OnPlane repo access** (`swing-app`) was refused to this session; the OnPlane method was taken from its Drive documents instead.
4. **Six area readings to confirm** (which catalog sections govern which part of the app): routine under P, messages under V/W/§AI, gym under AN, chat under §AA, brain under BP1, shell under Z.
5. **Coupling to the JARVIS seat.** HAiGEN's CI reads JARVIS's catalog, page list and 42 named JARVIS tests. A JARVIS change that adds a page or renames one of those tests fails HAiGEN's job until the catalog is rebuilt. That is the coverage check working, but it reaches into Michael's lane: his call how to run it.
6. **JARVIS's own CI has been failing on main since Nov 15** (the chat tool tests time out at one second). Not caused by this branch; the same tests fail on main at 39b3783.
7. **House AI and Gemini**: the Record names them only in the order. What each one is, and who runs it, is not written anywhere this seat can read.
8. **Astra**: recorded as a person-seat that runs on ChatGPT ("Sent to Astra (ChatGPT)"), not as an alias of ChatGPT, because a later entry says "a fresh regular ChatGPT chat (not Astra)". Confirm.
9. **The keyboard record disagrees with the code** (found by the inventory critic): CLAUDE.md says the iOS keyboard option is deferred, but `@capacitor/keyboard` is installed and wired. One of them must be corrected.
10. **Dave's exact words for the Dec 7 order**: the Record holds the order as relayed; his own words were asked for.

## Done since the last report, with what it found

- **Catalog accounting.** Of the 52 rules no check named: 42 are held by JARVIS tests that do not name them (each named by file and exact test; the law fails if one is renamed); 4 now have new checks (Notice Law, Plan My Day, capsule backstop, quality pass); 3 superseded, 2 need an eye, 1 is process, each with its reason.
- **The gate.** Catches a log cut short, content swapped after a decision, a result filed under the wrong call, an approval made after Dave lowered the AI's freedom, and time running backwards. Ten forged logs, each with its hash chain recomputed, are each caught.
- **The alignment grid (catalog H)** was marked "needs an eye": jsdom has no layout. Next step is a real-browser check, measured the way the Whole Day card is.
