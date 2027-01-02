# HAiGEN, the design law

Written 29 December 2026 from the settled record: `CLAUDE.md` and the dated records under `docs/catalog/`. Nothing here is new. Each
section gives the rule in force, names in one line what it replaced, and lists its sources. Where two records disagree and no later
word settles it, the disagreement is in `docs/catalog/builders/F.md` for Dave to rule on.

His picks are settled and nothing here substitutes taste for them. His ruling of 22 December 2026: "ALL of his picks go into the
build ... Where a pick and the current app disagree, the pick wins." Where a later signed word and an older pick disagree, the later
one stands.

## 1. The form (F1 to F6)

Signed by Dave on 20 December 2026, relayed 21 December.

| Pick | In force |
|---|---|
| F1 | Withdrawn. He signed A, the day as HAiGEN's first message. His redesign order of 23 December 2026 replaced it: the app opens on the conversation and nothing is stacked on it. |
| F2 A | HAiGEN writes on the page. His words sit in a bubble. |
| F3 AB | The sidebar, his write-in "Can we combine a/b?", built on his 22 December ruling. Its order was the seven doors (25 and 26 December) and is four doors and the gear since 30 December 2026 (`CLAUDE.md`, "Everything should be easy"). |
| F4 A | A place opens full screen over the conversation. |
| F5 A | Asking for a place gets an answer card, and the card carries the way to the full page. |
| F6 | His own words: "Can it be like muse? A main chat but can create separate ones if necessary?" |

Wide screens: the sidebar stands beside the page at 768, and its places become a rail at 1024.

Sources: `CLAUDE.md` (The design system; The form; The redesign), `docs/catalog/HAiGEN-DESIGN-SYSTEM.md`,
`docs/catalog/design-picks/README.md`, `docs/catalog/PICK-LEDGER.md`.

## 2. One look on every screen (23 December 2026)

- Lines on the page, never boxes.
- One icon set, regular weight, in ink.
- Colour is for late, due, done and an area's dot.
- A warning is one plain line. Only its icon wears the warning colour.
- An empty section is not drawn. An area page ends in one "Add to ..." line.
- One Back per page, in the shell's bar. The browser's Back is the app's Back.

Replaced: family hues on kind icons (pick 3.10) and "all icons colored in" (5 October 2026).

Sources: `CLAUDE.md` (The redesign), `docs/catalog/PICK-LEDGER.md`.

## 3. The signed look: D3 A, D4 A, D5 B

Signed by Dave in the app on 22 December 2026, as direct rulings (`design.d3`, `design.d4`, `design.d5`). The orders are copied into
`jarvis-app/src/core/orders.ts` and the kit reads its look from them.

- **D3 A, Large Name and a Sentence.** A page opens with its name large and one sentence about what matters there.
- **D4 A, Large Words.** A section is named in large plain words.
- **D5 B, Line With a Small Icon.** An item is a plain line with a small icon for what kind of thing it is, on the page and not in a
  box.

A check is not an icon: a task line is its check, then its kind's icon, then its words. Every settings, menu and options line has a
named icon. A notice wears the 20px icon and no tile.

A screen off the system is named with a reason in `core/exceptions.ts`. `SETTLED` is his own earlier word. `NOT_MOVED` is debt, not a
ruling: Full Day (by name), writing screens, screens in use, and loading and error screens.

Replaced: the tinted header (kit pick a), the boxed list and the bold row name on a page.

Sources: `CLAUDE.md` (The design system), `docs/catalog/CATALOG-STATE.md`, `docs/catalog/picks/README.md`,
`jarvis-app/src/core/orders.ts`, `jarvis-app/src/core/exceptions.ts`.

## 4. Strong heads (26 December 2026)

Dave: "How can we do a better job with subheaders, sectioning off, heirachy, constrasting, color coding ect?" Then: "finish
brainstorming then apply all of them".

- A section head is a strong head on every page: a 2px line in ink, the name at 24 bold, its count small at the right. It is still
  large plain words, never caps. The section gap stays 20.
- Sheets, cards and the workout pages keep their own heads.
- A field head on a record page is a small label, never a strong head over one line.
- Full Day opens one section at a time. No other page folds.
- The last line above a strong head draws no hairline of its own.
- How far along a thing is, is a meter 64 wide and green under the count, never a bar the width of a row, and never a percent.
- Three or more Holding Steady are one line with a count. A list of names is never drawn as a paragraph.
- What is due leads and what is done goes last.

Replaced: the measured head of D4 A (25 regular), by his order.

Sources: `CLAUDE.md` (Strong heads, the Full Day fold and the Briefing), `docs/catalog/STRONG-HEADS-2026-12-26.md`.

## 5. The foundation numbers

Ruled by Dave on 17 December 2026 (the twelve cards of the P1 wrap-up page), with the numbers his picks added on 22 December.

| Thing | Value |
|---|---|
| Side margin | 22 |
| Row height | 56.5 |
| Action height | 56 |
| Card radius | 16 |
| Button radius | 16 |
| Page title | 30 bold |
| Section gap | 20 |
| Icons | 22 |
| Sheets | 90% of the screen, 160 ms |
| A reading sheet for a record | 76% |
| Page entrance | 180 ms |
| Press tint | 100 ms |

- **Typeface:** Poppins, ahead of the system stack. It is the app's own file. It is wider than SF, so expect earlier truncation.
- **Surfaces:** page `#FFFFFF` light and `#070707` dark. Cards and fields `#F3F3F3` light and `#202020` dark. The card is flat: no
  gradient, no rim, no blur. No cream and no warm charcoal.
- **A second button is words only.**
- **Every line's mark stands on the page margin (22), its words at 54,** and its hairline is the width of the line. A list never adds
  padding of its own.

Replaced: the warm neutrals and the 24 card radius of 5 October 2026, the page's hard-coded 20 margin, the catalog's 62 row, and the
hold on Poppins in the build-ready catalog (section 1.5, H1).

Sources: `CLAUDE.md` (P1 foundation rulings; The form; One left edge), `docs/catalog/P1-BUILD-STATE.md`,
`docs/catalog/PICK-LEDGER.md`, `docs/catalog/VISUAL-2026-12-24.md`.

## 6. Colour

- **The action colour is Mono:** `#101010` in light, `#FFFFFF` in dark. The ink on a fill is the opposite.
- **Four palettes,** light and dark: Champagne (the default), Sage, Carbon, Glacier. Every surface reads palette roles. A literal
  gradient or sheen on a control is the old look coming back.
- **Red is the system red only:** late, destructive, an error, and the red category.
- **Colour is for meaning.** Amber for due, red for late or destructive, green for done.
- **Light and dark differ in colour only.** Size, weight, spacing, shape and icon style are the same.
- **A new best is gold, never brown.** Dave, 26 December 2026: "This should be more gold. That's brown." In light it is one gold,
  `#B88A00`, on every palette, with no wash and no glow. It is under 4.5:1 on purpose. Do not darken it to pass a contrast check. The
  number stays bold and "New Best" is said in words beside it. Dark is the palette's own gold.

Replaced: brand red as the action colour (5 October 2026), and the catalog's Honey `#705400` for a best in light.

Sources: `CLAUDE.md` (P1 foundation rulings; Quiet-5; The workout, redesigned; Row actions, warm neutrals),
`docs/catalog/P1-BUILD-STATE.md`, `docs/catalog/NEW-BEST-GOLD-2026-12-26.md`.

## 7. Words

- **Title Case** on every line the app writes, and the word behind a leading number is capitalized: "2 Blocks", never "2 blocks".
- **Short copy.** The app does not talk in long sentences on lists and meta lines. A failure is two fragments joined by a middle dot,
  cause then fix.
- **A page's own sentence is the one exception by design:** each page opens with one true sentence (D3 A). A sentence never opens on
  a digit on the training pages.
- **12-hour times.**
- **One grey per row.** A row with nothing to say shows nothing.
- **Facts are spans and the dot is drawn by CSS,** never typed into a string.
- **A word that says something is under way ends in the one ellipsis** ("Saving…"), never three full stops.
- **A name in a sentence that opens something** wraps with the sentence. It is never a button in the middle of a line.
- **The sidebar's word for a page is the page's own name.**

Sources: `CLAUDE.md` (The visual catalog is a hard gate; Every wait looks like the app; AI failures; Strong heads; One left edge),
`docs/jarvis-unified/VISUAL-CATALOG-GATE.md`, `docs/catalog/WAITING-2026-12-27.md`.

## 8. Taps

- **A tap is measured by his ladder, and as the hit, not the drawn box** (Dave, 20 September 2026): chips 28, capsules 34, the rest
  44.
- A line that takes the tap for a small control inside it says so with `data-forwards`.
- **A tap is answered the moment it lands.** Every button, link and named control dims while pressed, unless its family draws its
  own pressed look.
- **Row actions** (5 October 2026): tap a row for its sheet, swipe for its quickest action, long press for the menu. The completion
  check stays on the row.
- **A swipe is a second way, never the only way** (28 December 2026). A basic action is in sight in plain words.

The record also holds a 48 target from his pick fine:18 (`--tap-min`, 22 December 2026). The audit of 27 December measures by the
ladder. The two are listed in `docs/catalog/builders/F.md` for his ruling.

Sources: `CLAUDE.md` (The standard audit; Every wait looks like the app; Row actions; Everything should be easy; The form),
`docs/catalog/STANDARD-AUDIT.md`, `docs/catalog/PICK-LEDGER.md`.

## 9. The focus ring

The ring is the palette's own Action colour, 2px solid, with a faint 12% wash inside and no outer glow. It traces the field's whole
shape. It sits outside the control, except where a clipping container would cut it, where it is drawn inset.

Dave, 20 December 2026: "No teal glow anywhere that's not a brand color." "ITS NOT TEAL. USE AN APP COLOR. And I don't want a strong
glow at all."

Replaced: the teal glowing outline of 17 December 2026.

Sources: `CLAUDE.md` (P1 foundation rulings), `docs/catalog/P1-BUILD-STATE.md`, `docs/catalog/HAiGEN-build-ready-catalog.md`
(section 1.4, G1).

## 10. The top bar: no blur, in any of his apps

Dave, 23 December 2026: "I want this fixed forever." And: "And I never ever ever want to see this blurry shit at the top of another
one of my fucking apps."

- Nothing in the app blurs, frosts, fades, masks or scales the top bar, what is in it, or the page it sits on. The bar is the solid
  page colour.
- On an iPhone nothing is drawn in the band iOS blurs by itself. Everything starts at `--top-clear`, which is the clock plus 46, never
  at the raw inset. The blank strip above the bar is there on purpose. Closing it brings the blur back.
- The build fails if either half is broken (`tools/bar-gate.mjs`, `laws/topBarSharp.test.ts`).
- With the keyboard up, the conversation fits the visible band.

No browser off an iPhone draws iOS's own blur, so his phone is the last word.

Sources: `docs/catalog/NO-BLUR-LAW.md`, `CLAUDE.md` (The redesign; The form).

## 11. Waits

Dave, 27 December 2026: "haigens visuals and loading, processing, ect still are subpar. Brainstorm on all and vastly improve all."

- A wait is the page's own line, unfilled, on the page: a mark on the margin (22), words at 54, the row's height. Never a box, a
  circle or a rule between lines.
- A page still arriving holds where the name and the one sentence go.
- Both draw nothing for 400 ms (his pick fine:47).
- A new loading state uses one of the two. Never an empty screen.
- The first paint asks nothing of another server: no stylesheet, font or script from another origin.
- The launch screen is the mark, the name and one thin line past 700 ms. It lifts on a drawn first screen. The mark's place is held
  before its picture arrives.
- The conversation's working line is led by three moving dots, opacity only, never read out.
- A page's bars have a limit of their own. Past it the page says it cannot be reached, with Try Again.

Sources: `CLAUDE.md` (Every wait looks like the app and reads one way; The app opens whether or not the server answers),
`docs/catalog/WAITING-2026-12-27.md`, `docs/catalog/SERVER-SILENT-2026-12-27.md`.

## 12. Alerts and notices

- **One alert, one shape** (24 December 2026): icon on the margin, words right after it, the action after or under them on their
  edge, no box, nothing cut.
- **Every notice swipes away,** out of view only, never as a yes or a no.
- **A problem line is never drawn with nothing to tap.**
- **A failure toast stays until he closes it.** One action and Cancel share a line.
- **A new Undo toast never evicts a live one.**
- **A toast under an open sheet is invisible,** so close the sheet first. His pick toast B (20 December 2026) anchors feedback
  above the top visible sheet. The record names only its "errors stay" half as built.
- **The handover is one line,** never a list, a card, a greeting or a bubble. The pinned line is the one thing drawn above his
  conversation, and only when he pins. Both sit close to "nothing is stacked on it". If he calls either one stacking, it comes out.

Sources: `CLAUDE.md` (The form; Every problem carries its fix; The handover; Every message action; Speech, chat talk and stacked
Undos; Email, 2026-10-13), `docs/catalog/PROBLEM-HAS-FIX-2026-12-26.md`, `docs/catalog/DELIVERY-LANES-2026-12-27.md`.

## 13. Sheets and records

- A task, an event or a person is read in one sheet first (detail B). Edit goes on to its page. The sheet carries "Ask HAiGEN About
  This".
- A record's sheet leads with its finish ("Mark Done"), then the day, then the rest, with Delete last. Its close word is Close.
- An event sheet leads with its day and time.
- A sheet is a dialog, and a picked chip is pressed (`aria-pressed`).
- Labels sit above fields. Optional fields are marked. Labels stack above values at large text.
- A page's foot that must stay in sight carries `data-page-foot`.

Sources: `CLAUDE.md` (The form; Everything should be easy, the E-list; A quiet day; Strong heads), `docs/catalog/PICK-LEDGER.md`,
`docs/catalog/EASY-LIST-2026-12-29.md`.

## 14. The frozen TV guide

Dave, 27 September 2026: "For no reason are we ever getting rid of that. It should never be edited. It should never be touched. It was
the one thing I was happy with the whole time."

The scrolling day card on Full Day is frozen. A test hashes it and fails the build on any edit. It is changed only on his own words,
and the hash is updated with his quote. TV Guide Scroll is his option. It starts off since 23 December 2026, and On brings the guide
back moving as frozen.

The Whole Day card is measured in a real browser at 390 before a change to its rows is called done.

Sources: `CLAUDE.md` (The Today TV guide is frozen; The Whole Day card is measured in a real browser; The redesign).

## 15. The workout pages

- One page, three sizes of number, one filled button.
- Rest counts from the end of his words and is only shown while the set waits.
- Every line on these pages is one part: icon, name, facts, and the number he came for at the right.
- The finish is a page that asks: the plan beside what he did, filled where they differ.
- A best is gold (section 6).

Sources: `CLAUDE.md` (The workout, redesigned), `docs/catalog/P1-BUILD-STATE.md`.

## 16. The gate, and the definition of done

Dave, 5 October 2026: "I am sick of this shit." Every addition or change that draws anything is run through the catalog before it is
called done. There is no exception for a small change.

A UI change is done when:

1. What is drawn is named: every new or changed text run, chip, fact, button and row.
2. Each is checked against the catalog rules.
3. A test renders the real component and holds the property.
4. It has been seen: the real component through the real stylesheets, at phone width, dark and light, with text size pinned.
5. The laws pass. A law that blocks a correct change is reported, never edited around.
6. The report ends with one line: "Catalog: checked, no drift", or what was found and fixed.

The machines that hold it:

- `tools/catalog-gate.mjs` runs first in the build and refuses a page off the signed picks.
- `tools/bar-gate.mjs` holds the top bar.
- The laws under `jarvis-app/src/laws/`.
- The route and state walk, `tools/route-states.mjs`: eight passes (430 light, dark, Reduce Motion, rotated, 390, 375, large text,
  offline) and twelve checks. A new check gets a planted fault, or its silence proves nothing.

A preview sent to Dave pins its text size. A preview is built by rendering the real component, never by hand-writing a mockup. A
preview is not proof of what his phone does.

Sources: `CLAUDE.md` (The visual catalog is a hard gate; The standard audit; Previews), `docs/jarvis-unified/VISUAL-CATALOG-GATE.md`,
`docs/catalog/STANDARD-AUDIT.md`, `docs/catalog/STATE-COVERAGE.md`, `docs/catalog/CATALOG-STATE.md`.

## 17. Open, and not his

These are not settled. Do not settle them.

- **F7,** the agents' conversation as a place with a switch on the main screen. It is built as the switch in the top bar on his order
  of 22 December 2026, but the pick itself is not signed.
- **D6 to D12:** the switch, numbers as boxes or words, a record as a sheet or a page, where a place's settings live, the Brain's
  grouping, Health's double meaning, where a page's own action sits.
- The pages in `NOT_MOVED`. Nobody ruled them.
- The four-door menu. It waits on his yes.
- Whether the handover line and the pinned line count as stacking.
- The workout's hard-coded red Start button, left red when he ruled the action colour. His call.
- The items listed under "Still open on Dave's word" in `CLAUDE.md`. The five overload gaps on that list were answered by his
  system picks of 20 December 2026 (step B, band A, compound B, block B, stall B), so that list is out of date on them.

Choices that were Duet's under his "You decide", and are his to change with a word: Events B (Schedule's event line everywhere), the
menu's fold, and the small calls inside the menu and Settings B.

Sources: `CLAUDE.md` (The design system; The form; Still open on Dave's word), `docs/catalog/HAiGEN-DESIGN-SYSTEM.md`,
`docs/catalog/PICK-LEDGER.md`, `docs/catalog/P1-BUILD-STATE.md`, `docs/catalog/HAiGEN-System-Picks.json`.
