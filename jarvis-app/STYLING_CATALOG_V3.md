# JARVIS Styling Catalog V4.26 (2026-09-16)

## V4.4 revision (Dave's picks, 2026-08-21). Supersedes conflicting earlier rules.

Three laws were revised deliberately, each recorded at its own rule: **A.1** (fifteen colours -> twenty-four, grouped), **O.5** (row pill: wash -> outlined), **O.11** (nesting inside a holding block). One red now serves the whole app: brand `#FF2B3C`, with every shade derived from it. The four unrelated reds that preceded it (`#FA233B` chrome, `#FF453A` chip wash, `#DC1E2A` fill, `#FF3B30` light) are why shades muddied each other.

**GLYPHS ARE CHROME, NOT TEXT.** `--accent-tx` went red -> white to fix salmon text on cards, and twenty-two rules inheriting it turned their ICONS white as collateral (Dave: "I never signed off on changing the icons"). Icons take `--accent-chrome`. A token that serves two roles will eventually be changed for one of them.

# JARVIS Styling Catalog V4.0 (The Branded Library, 2026-08-18)

## V4 revision (Dave's picks, 2026-08-18). Supersedes conflicting V3 rules.

1. EIGHT SURFACE KINDS cover every screen: A nav list · B content list · C settings tree · H hero (Today only) · D detail/record · S sheet · O overlay · K canvas. A screen that fits none is a design bug and gets restructured.
2. NAV LISTS (More, Brain) are HEADERLESS: one flat list, every glyph the brand red in the FILLED state. Brain carries exactly ONE mini-caps boundary label (Your Categories + count) where user content begins; More separates the trailing Settings cluster with the one legal unlabeled gap (.lib-gap, 32px). Nav rows are name-only.
3. FILLED GLYPHS ARE DRAWN AS FILLED SHAPES (shared/filledIcons.tsx), detail cut out in the page black. Pouring fill into stroke icons makes blobs and is banned. Outline stays the content-row state; one list never mixes states. Law-tested.
4. BRAIN REORG: Contacts, Decisions, Life Philosophy, How You Write, Values, Your Routine as one flat nav list; categories as one flat block ordered org → health → people → plain; the per-kind sub-labels are retired.
5. SETTINGS wears the SAME sectioning as everything else: mini-caps labels (.sh2-caps) over flat full-bleed rows, and joins the red wash: every Settings glyph is a FILLED brand-red shape (Dave 2026-08-18, "settings in all red too"). The inset-card treatment was never approved and is dead.
6. MINI-CAPS (.sh2-caps) is the ONE small-label style: nav boundaries and Settings groups. CONTENT lists keep bold sh2 heads with counts (Decisions never counts).
7. DETAIL PAGES ride a static condensed bar: the .nav-bar is now sticky glass with a centered inline title (the iOS push-page form), consistent with the chassis without per-file rewrites.
8. NO FLOATING ADD ROWS: every in-list create action is a centered accent row (.row-act: Add Project, Add Goal, Add Account, Add Category, Add Block). The red plus tiles are retired.
9. LETTER TILES are retired from list rows: content rows lead with the bare type glyph in the category/slot color (projects folder, accounts wallet). Detail-page heroes may keep their identity tile.
10. CAPS QUALIFIERS leave section counts ("4 ACTIVE" → 4). Capitals lead every middle-dot segment in composed metas too ("55 days · No reply").
11. BANNERS: every offer is a promo card (the stalled-project First Step included).

## L. Page order, hierarchy, and flow (V4, Dave 2026-08-18: "the pages right now don't make sense")

1. ONE VERTICAL GRAMMAR on every page, top to bottom: bar → large title (+search) → alerts → primary offer → sections → trailing actions. A page never interleaves these bands; a thing in the wrong band moves, it doesn't get restyled.
2. ALERT DISCIPLINE (the landing-page chaos fix): alert cards render in one fixed priority order (decision revisit > failed automation > automation receipt > where-you-were) and AT MOST TWO show per open. The rest wait for the next open; nothing is lost because every card is also reachable from its home surface. Offers (weather connect) yield when the alert budget is spent.
3. TODAY FOLLOWS THE DAY (V4.4, Dave 2026-08-19: "the order should have the same flow as the day"): hero → NOW (this minute, always first, always carrying an action) → HEADS UP (the one notice stream) → UP NEXT (what's next) → YOUR DAY / TONIGHT (the schedule) → TOMORROW. Nothing about this minute may sit below tomorrow, and nothing else may insert itself.
3a. ONE NOTICE STREAM: every alert, receipt, offer, standing fact, and suggestion renders under the single "Heads Up" head, in fixed priority order (day draft > decision revisit > failed automation > automation receipt > re-flow > overflow > where-you-were > money > email > AI suggestion > fresh start > weather offer). Loose promo cards floating between sections are banned; a new notice joins the stream or it does not ship.
4. EMAIL's canonical order: bar (compose) → title → search → account and filter chips → the one Needs-You promo card (Deal With It · drain) → Needs You → Waiting On → The Rest fold. The floating headline sentence is retired; the sections say it.
5. LIST PAGES (B): title (+bar action) → search when earned → content sections. NAV PAGES (A): title → flat rows → boundary label → user content → gap → system cluster. Detail pages (D): static bar → identity block → fact blocks → chain blocks → provenance → actions (change above delete, delete always armed).
6. FUNCTIONALITY BAND: a page's ONE primary action lives in the bar (create) or the one promo card (triage); in-list creates are trailing .row-act rows at the END of their section, never floating mid-list. Destructive actions are the LAST thing on a page.
7. FLOW LAW: every list row opens its record in one tap; every record reaches its parent list in one back; every alert card resolves in at most two taps and never navigates away without the action completing. Search results open the exact record. No screen dead-ends: an empty state always carries its action.
8. THE WRITING CANVAS (notes): document title, 17px body at 1.6 leading, block chrome invisible until the block has focus, compose bar sticky at the bottom. Writing surfaces put words first and controls second.

## M. Populated-round anatomy (V4.1, Dave 2026-08-18 populated previews)

1. THE WRITING TOOLBAR: every note pins a chip toolbar to the viewport bottom (the tab bar is hidden while writing, so the toolbar owns that edge): Text · Heading · List · Checklist · More (accent). Each chip creates its block and drops the caret in it. The chip row scrolls sideways, never clips. Markdown shortcuts ("# ", "- ", "[] ", "1. ") are law on text blocks.
2. DECISION LIST ANATOMY: colored glyph (category color when linked, purple when free-standing) → name line (decision sentence, wraps to two lines max, never one-line ellipsis) with the recorded date quiet at the right → sub line "Because {why}" with the linked home as a colored semibold fact. No counts anywhere in Decisions (spec law).
3. PROJECT LINKING: Area and Goal are chip pickers on the project detail page itself, saved inline through attemptWrite. Linking never requires the edit sheet.
4. DEMO MAIL: demo builds render the email anatomy from a fixture component (DemoMail) gated by an explicit demoMail prop, never by environment sniffing. The fixture mirrors rule L4's canonical order exactly; when it drifts from the real MessagesFlow layout, the fixture is the one that's wrong. Its compose is a real typing surface (To, Subject, Message all work); only Send explains itself.

## N. The writing system (V4.2, Dave 2026-08-19: "dig deeper with the writing features")

1. INLINE RICH TEXT: storage stays plain text with markers everyone knows: **bold**, *italic*, ==highlight==, ~~strike~~. Blocks render formatted when read, raw when edited. A tap on formatted text drops the caret at the tapped character, mapped through the markers. No HTML in the data model, ever.
2. THE SELECTION BAR: select text in a text block and a floating bar appears above the selection: bold, italic, strike, highlight. Re-applying a format removes it. The bar never steals focus from the canvas.
3. UNDO AND REDO ride the editor's nav bar. Every block mutation snapshots first (50 deep); undo restores wholesale. Disabled arrows show at 30% opacity.
4. TURN INTO lives in the block menu: any text or heading converts to text, heading, list, or checklist in place, keeping its words.
5. EMPTY STARTERS: toolbar-created text and heading blocks start empty with a placeholder; the first keystroke is the writer's.
6. THE QUIET WORD COUNT sits centered under the last block in the muted meta ramp.
7. EVERY LONG-FORM SURFACE IS THE CANVAS: brain docs (Philosophy, Writing, Values, Routine) write on the same borderless page as notes: 17px at 1.6, accent caret, no boxed input. A boxed textarea on a writing page is a violation. Form sheets (task, event, decision, person) stay forms: labels, boxed inputs, segments.
8. TEMPLATES DELIVER WHAT THEIR CARD PROMISES (law-tested): Meeting Notes opens dated ("Aug 19 · Attendees") with Agenda / Decisions / Action Items; Project Brief carries Objective / Key Dates / Tasks / Notes; Journal opens with today's first entry ready to write; Tracker opens with an editable row.
9. THE TRACKER IS A LIVING TABLE: every cell edits in place, Add Row grows it downward, the header's + adds a column, and a column whose cells are all numbers (or money) sums itself in the bold sum row. The sum is computed at render, never stored, so it can't go stale. Table writes are serialized through one queue reading fresh state, because a cell's blur-save and an Add Row tap land back-to-back.
10. BLACK STEEL CANVAS, NUMBERED (Dave's final pick, 2026-08-19: "5 with 4's numbering"): every document heading renders as a red counter number (12px bold tabular, 65% opacity, CSS counter so it renumbers itself) followed by the heading in red mini-caps (12px, bold, 0.14em tracking, uppercase via CSS) and a dotted red leader running to the margin. Doc titles are 26px at -0.01em; body 16.5px at 1.6, tight rhythm (the mock's density IS the design). Tables are steel: surfaced card, quiet header band, red-washed Total row with the accent total. The meta block (grey 14.5px) frames the document under its title. A section head without its number, red caps, and leader is a violation.
11. STEEL HEADS APP-WIDE (Dave 2026-08-19: "Proceed"): every section head in the app is the steel head: .sh2 renders red mini-caps + dotted leader + quiet count; detail-page group labels (.grp .eyebrow: Decided, Because, Details) rode the same treatment until §AM. AMENDED 2026-09-26 (§AM, handoff #541): since §AM (2026-09-25) .grp .eyebrow is quiet, --tx-3 with a --divider dotted leader, because a label cannot be tapped and brand red means tap me. Two exceptions, both principled: bottom-sheet form labels stay quiet grey (a sheet is a form, not a page), and colored category kicker eyebrows keep their category colors (color IS their information). sh2-caps is absorbed; there is ONE section-head style in JARVIS. Settings is a registered headerless nav list (Dave 2026-08-19): eleven rows, no group labels, group order preserved in row order.

Everything below is the V3.3 base that still stands, minus rules superseded above.

# JARVIS Styling Catalog V3.3 (APPROVED 2026-08-18, Library edition)

## K. The iOS label ramp and the promo card (V3.3 revision, approved 2026-08-18)

1. TEXT HIERARCHY is the iOS label ramp: titles pure white; secondary text EBEBF5 at 60% (the system secondaryLabel); tertiary at 30%. Light theme mirrors 3C3C43 at 60/30. Meta is 15px. Recede comes from color and size, never from casing.
2. META CASING: sentence case with proper nouns kept ("Apple Music Hip-Hop"), middle dots divide facts, a single trailing period is legal in promo subs. Forced-lowercase meta is retired. ANYTHING STARTING A LINE, and anything after a middle-dot section break, starts with a capital ("Signed out · Reconnect for mail"). Law-tested on subs, metas, and toast receipts. **SUPERSEDED 2026-09-26 (Dave's pick, the pass-off): meta is Title Case too. See H2.**
3. COLORED HIERARCHY SLOTS: one colored fact inside a grey sub (.fact-warn/.fact-good/.fact-red/.fact-sky/.fact-purple, semibold), kickers may take a systemic color, values keep intent colors. One colored fact per sub, no more.
4. BANNERS are the PROMO CARD (Option C, Dave's pick from Apple Music's Find Concerts card): elevated #1C1C1E card, circular gradient icon badge (amber = moved or slipped, yellow = restore, sky = weather, red = failure, green = money, purple = decisions), white nowrap title, grey sentence sub, X where dismissible, actions as full-width grey pills with accent text (quiet variant grey text). Tint washes and left color bars are retired from banners.
4b. IN-CARD ACTION ROWS: a full-width centered text row inside a card is `.row-signout` (red) ONLY for destructive acts; its non-destructive sibling is `.row-act` (accent). Armed-tap confirm stays the pattern for destructive rows. Decision Record's Change It / Delete Decision pair is the reference.
4c. RECORD BLOCK TEXT (Decision Record, 2026-08-18): a record page reads as eyebrow-labeled cards; the primary fact is `.dec-main` (20px semibold white), the reason `.dec-why` (body, second rank), superseded lines `.dec-old` (struck through, tone neutral by law), quiet facts `.dec-meta`.
5. THE NO-WRAP LAW: titles never wrap, they ellipsize (conn-name, lib-name, sched-title, task-title, promo-title, sh2, empty-title, page titles). Subs clamp at two lines. Copy is written to fit. **AMENDED 2026-09-26 (Dave's pick, the audit leftover): a task's name (`.task-name` on the ruled task row, and the dealt row's `.hl-title` on Today) takes two lines before it ellipsizes, because the star, the checkbox and Start leave it too little room for one. Every other title keeps the one line.**


Approved by Dave 2026-08-18 with the Library chassis (Design 2 + the red energy line) applied app-wide.

## J. The Library chassis (Design 2, LAW for every page)

0. SECTIONS ARE LABELED, ALWAYS (universal sectioning law, Dave 2026-08-18): every group of rows sits under an sh2 head, bold Title Case at the left edge. Whitespace is never the group label; unlabeled gapped clusters are a review-blocking violation. The sh2 right slot carries a count or See All on CONTENT lists only (All Notes · 2); nav and settings sections leave it empty; Decisions never counts (guilt-metric law). One list chassis on every page: same row height, same glyph column, same divider inset. Search lives under the large title on lists that exceed a screen or hold user content; small nav hubs do not get one.

1. Every page carries the sticky bar (shared/PageHeader): transparent at rest; the moment the large title scrolls under it, it condenses into glass with the centered page title, a hairline, and the red energy line. Page actions are circular accent buttons IN the bar, never floating. Back buttons ride the bar.
2. Large titles and search live in the scroll, always in the same slots. Nothing ever collides with the status bar.
3. Navigation and plain lists are FULL BLEED: bare colored glyphs (RowGlyph / lib-row), large names, hairlines inset to the text edge. Cards are retired from lists.
4. Cards survive ONLY for: stat strips and heroes (money, Now), banners and tips, sheets and overlays, and the day-draft proposal card. That scarcity is what makes them read.
5. Section heads are the bold sh2 form: Title Case at 16, count or See All at -16. Type tiles no longer lead sections.
6. Data rows stay full bleed with their own leading column: checkbox (tasks), time column (schedule), colored glyph (everything else), category dots where the category is the datum.

Supersedes the old 25 catalog files as the styling rulebook. Visual truth stays jarvis-design-system.css + uniformity.css + components.css (flagged sections). This document is the rules layer: what every screen must do with those pieces. Once approved, every new screen and every rebuilt screen is gated against this.

## A. Color is systemic, and the palette is FULL

1. TWENTY-FOUR systemic colors, GROUPED BY FAMILY in the picker (V4.4, Dave 2026-08-21: "I need way more colors"). Warm: orange, amber, yellow, coral, rust, sand. Pink & Purple: pink, rose, magenta, plum, purple, violet. Cool: blue, indigo, sky, cyan, teal, slate. Green & Earth: green, mint, lime, olive, graphite. Twenty-four in one flat grid is a pile, not a palette; grouped, you scan to the family and pick inside it. The nine added values were DERIVED, not eyeballed: each was searched for a value that carries black on its fill and clears 4.5:1 as text on the worst surface in its theme, so all three colour laws pass without a hand-kept exception. RED IS NOT A CATEGORY COLOUR: it means primary action everywhere else, and the picker has not offered it since the Apple Music pass (legacy red categories render as orange). Type tiles draw from the same set (nav-tile-* expands to cover every one). Nothing that has an identity is ever gray.
2. Category color follows the category everywhere it appears: tile, dot, chip, avatar accent. Same category, same color, every time.
3. Fixed type-tile assignments stay: task blue, event sky, note yellow, money green, person teal, project indigo, goal purple, gym and time orange, insight purple, mail teal, chat and JARVIS-made red.
4. Intent colors: good green, warn amber, error red, info sky. Status always wears its intent color.
5. Every palette color gets a matching TINT token (16% alpha family) for banners, pills, and stat tiles, so tinted surfaces scale with the palette instead of being limited to red, amber, green, sky.
6. Interactive elements wear the accent. Grey is only for secondary text and dividers.

## B. Every string has a role

Legal text roles, and nothing else:

- Page title (nav-large) and eyebrow above it
- Section head: colored tile + Title Case name, count pill on the right when there is a count
- Row: name (conn-name) + meta (conn-meta), meta short with middle-dot dividers, never a sentence
- Urgency span: colored uppercase, never a filled pill
- Pill: status, tier, or count only
- Stat tile: a number worth reading at a glance, tinted by meaning
- Day divider: the day said once above a group, never repeated per row
- Banner title + meta (see D)
- Empty state title + sub (see E)
- Legal pages and onboarding conversation are the only prose surfaces

A string that fits none of these gets restructured, not styled in place. No standalone explainer paragraphs outside cards ("page-explainer" is retired; its content moves into card rows or dies).

## C. Everything actionable is a control

1. Copy that names an action IS the button. "Needs Google setup · Settings, Connections" is illegal; "Open Connections" as a button is the law.
2. Choices are chips. Selected state is the filled chip. Bounded choosers (chat, pickers) are chip rows, capped, with a Never Mind escape.
3. Numbers the user sets are steppers; tapping the number opens the keypad (stepper-tap / stepper-edit).
4. Mode switches are segmented controls. On/off is the switch. Both iOS-native forms.
5. One primary action per surface, in accent. Secondary actions are quiet buttons or chips.
6. Counts render as pills (count-pill amber for pushed or slipped work; pill-blue and friends for status counts). Figures render as stat tiles.

## D. Banners carry meaning

- Amber banner (left bar + warn tint + orange tile + count pill): work that moved without you. Sweep receipt, slipped blocks, overflow. The repeat offender line is warn-colored (slip-warn).
- Accent-bar banner: an offer (Where You Were, weather connect). Leads with the type tile of what it offers. Tappable everywhere, gone the moment the user acts.
- Error form (sweep-error): louder than success, does not animate away, tap to retry.
- Success is quiet; failed automation is loud. Every banner leads with a tile, never bare text.

## E. Empty states

Icon tile + Title Case title + short sub. When an action exists, the button is IN the empty state. An empty state that tells the user where to go instead of taking them there fails the gate.

## F. Feedback

1. Every mutation shows a receipt toast, with Undo whenever undo is possible.
2. Destructive actions arm: first tap flips the button to "Tap Again to Confirm". Hard deletes state their count in the receipt.
3. Provenance is one short line (madeBy/sourceLine), rendered as meta, never a sentence.

## G. Copy laws (already tests, restated as catalog rules)

1. No em dashes anywhere (law-tested).
2. No sentences in rendered strings: no ". " followed by a capital (shortCopy law). Middle dots divide clauses.
3. Title Case for titles, buttons, section heads, with small words lowercase; sentence case only in conversational surfaces (casing law).
4. ALL CAPS only for eyebrows, kickers, pills, urgency, times.

## H. The alignment grid (LAW)

Four locked columns on every screen: page margin at 16, leading tile at 16 (28pt tile + 12 gap), text edge at 56, trailing edge at -16.

1. One text edge per card: tiled cards indent every text to 56; untiled cards all at 16; a card never mixes.
2. Dividers inset to the card's text edge, never full-bleed through a tile.
3. Trailing column: values, times, chevrons, pills share one right edge at -16; the chevron is always outermost.
4. Numbers are tabular (font-variant-numeric) wherever they stack: times, weights, money, counts.
5. Steppers share one fixed width so their values form a straight column across rows.
6. Section heads sit at 16, flush with the card edge; a section's count pill right-aligns at -16.

Plus the iOS baseline: 8/12/16 rhythm, 4pt grid, safe areas, cards elevated, both themes always.

Hit targets are **the Tap Ladder (H0)**, not a flat 44. This line used to say
"44pt minimum hit targets" and H0 says chips are 28 and capsules 34, so the
catalog contradicted itself and every reader picked the half that suited them.
Dave settled it on 2026-09-20: **the ladder wins.** A chip is 28 because four
views have to fit a phone row, and Apple's own segmented control is 32. Where a
control is deliberately under 44, the room is bought back with an expanded hit
area rather than a fatter pill (the `::after` inset, or the transparent border
`.pill-act` uses to escape its own overflow clip). tools/visual-audit.mjs knows
the ladder and reports a control against ITS rung, so a 28px chip is silent and
a 28px capsule is a finding. Tokens and classes only; no inline styles in app code; new CSS lands in the flagged sections of components.css.

## H2. Title Case, everywhere (law extended)

Title Case: page titles, section heads, row names, buttons, chips, sheet titles, tab labels. Small words (4 letters or fewer, mid-title) stay lowercase: a, an, the, to, of, in, with, for. ALL CAPS only for eyebrows, kickers, pills, urgency. Meta lines are lowercase fragments with middle dots. Conversation (onboarding, chat, check-ins) is sentence case. The casing law test extends beyond buttons to scan section heads, chips, row-name literals, and sheet titles; violations fail the build.

**THE WHOLE RULE (Dave 2026-09-26, the pass-off: "After dots and numbers is always title casing"; "Make sure all cases are addressed (ex: 45 min v 45 Min)").** Every word the app writes is Title Case: titles, row names, buttons, heads, chips, AND every grey sub line and facts line. The start of a line, the part after every middle dot, and the word after every number all follow it. Small words (a, an, and, at, by, for, from, in, of, on, or, the, to, with) stay lowercase mid-phrase; the first and last word of every dot segment are always capitalized. "Saves About 8 Min · Never Your Main Lift", "Sep 14 · Food and Beverage Store", "2 of 5 Lifts", "45 Min" (never "45 min"), "310 of 325 Lb". A compact clock or count keeps its shape ("3h 30m", "1:32:05", "10x"). Sentence case survives only where the app talks in sentences: chat, notes' bodies, onboarding and check-in prompts, and a field note that is a whole sentence. Dave's own typed titles (tasks, notes, projects, goals, events) are SHOWN in Title Case everywhere and stored unchanged. One formatter owns it, `lineCase()` in `shared/casing.ts` beside `titleCase()`, and the casing law scans every sub-line builder and literal so "45 min" cannot come back.

## H3. Cleaner visuals (approved polish set)

1. Depth tokens: one hairline top light and one card shadow token; cards and stat tiles use them, nothing hand-rolled.
2. Stat tile numerals bigger, tabular, tighter letter-spacing.
3. Hero light: daypart gradient wash on Today; day ring becomes a gradient arc with a soft glow, bursts at 100%.
4. Touch: rows compress on press; native haptic on completion. (REVISED 2026-08-22, Dave: "get rid of the glow effect" -- primary buttons are the flat brand fill with no halo, in both themes.)
5. Glass chrome: tab bar and large-title nav translucent with real blur, solid fallback for older devices.
6. Motion: one spring token shared by banners, sheets, chips; lists stagger on first paint only; numbers roll on change.

## I. Enforcement

- Laws as tests: em dash, shortCopy, casing, CSS-class existence, versioned keys, typed queries, AI gate, editing primitives.
- Lint gate: react-hooks rules (crash class), runs with tsc + vitest + build on every commit.
- Preview discipline: any visual change ships previews at 390x844 first; Dave approves before code.
- The five no-floating-text rules (section B, C) are the sweep checklist for every existing and future screen.

## O. The Button Law (V4.3, Dave 2026-08-19: "buttons are not rendering as buttons")

Every tappable action renders as exactly ONE of these, chosen by its slot. A bare unstyled <button> is a design bug.

1. BAR ACTION (.barbtn / .nav-action): icon or text in the nav bar. Page-level create and back live here.
2. PAGE PRIMARY (.btn.btn-primary): the one big red pill. One per screen, max.
3. PROMO PILL (.promo-pill / .promo-pill.quiet): actions inside a promo card only.
4. IN-LIST CREATE (.row-act): centered accent row at the END of its section.
5. ROW PILL (.pill-act): OUTLINED pill, brand-red border and brand-red text, transparent ground, inline in a list row (Nudge, Start, Escalate). V4.4 revision, Dave 2026-08-21, chosen from a rendered comparison. History worth keeping: this slot said "grey pill, accent text" until the Apple Music recolour made it a red-tint WASH with white text, mixed from SYSTEM red while every red beside it was BRAND red. That hue mismatch is why the pills read brown next to a red link, and it is what Dave reacted to. Outlined keeps the pill unmistakably red while leaving the FILLED red pill reserved for the one primary action per screen, so red still means what O.2 says it means.
6. SMALL PILL (.btn-sm): the one small doing-button (Add to Today, Link, Not Now). Always has a pill body: press-3 background, accent semibold text, 34px. Text-only small buttons are illegal; that's the head action's job.
7. HEAD ACTION (.see-all inside .sh2): accent semibold 13px text at the head's FAR RIGHT, after the dotted leader, never mid-head. An action cluster on a head (.sec-left: pause + Schedule) rides the same slot. The quiet variant (dismiss ×) is tx-3.

8. NO DEAD-END SURFACES (the ADHD rule, Dave 2026-08-19: "the more I can do and feel like I didn't have to think, the better"): any card or section that states a fact must also carry the tap that acts on it. Now offers Pick Something / Plan My Day when nothing is teed up; Tomorrow offers Plan It (and Plan Tomorrow when empty); every empty state carries its action (L7). A screen that tells him something and gives him nowhere to go is a bug.
10. THE DECISION KILLERS (Dave 2026-08-19, "I approve whatever you think is best"): four buttons exist purely to remove a choice, and they outrank prettiness wherever they conflict with it. Just Pick One For Me (Tasks' one primary, above the filters: opens the single best task, the list never has to be read). Move All to Today (one tap on an overdue pile, one Undo). Break It Down (splits a big task into 3-4 startable ones; the original is replaced, one Undo restores it; hidden when AI is off so the button never promises nothing). Tappable gaps (open time renders IN the timeline at its own hour, dashed, tap to fill).
11. OPEN TIME IS A ROW, NOT A FOOTNOTE: a gap belongs at the hour it falls, in time order, in the day list. A trailing list of "Open ..." rows under the day is banned in day view (week and month, having no timeline, keep it). V4.4 extension (Dave 2026-08-21): the day list stays in time order AT THE TOP LEVEL, and a block that HOLDS tasks draws them nested inside it at their own times. A focus block that says "tasks land here" while its tasks sit beside it as unrelated rows is the same failure this rule exists to prevent, one level down. Open time keeps its row exactly as before.

9. A DATE IS NOT A BUTTON: facts render as facts (.n, quiet meta). If a slot is styled like an action it must do the thing its words say.

10. THE CHEVRON IS A DRAWN ARROW, NOT AN ICON. `.chev` is a 7x12 box with two borders rotated 45deg and only renders correctly on an EMPTY element. Putting the class on an `<svg>` draws a rotated bordered box around a second arrow. Twenty-one call sites were doing exactly that. `<div className="chev" />` is the only legal form; `.chev-down` is the disclosure variant. Law-tested.
11. NO TWO CONTROLS IN ONE CORNER. A card with an absolutely-positioned dismiss and a one-row body puts the row's trailing control and the X in the same place. Any card carrying a `.promo-x` reserves the room for it on every row inside, so tap targets can never stack.

Positions are law: head actions right, in-list creates last, destructive actions last on the page (L6). The old icon-tile section head (sec-ico + sec-title) is retired from Today; JARVIS Noticed is a steel head like everything else.

## P. The Schedule (V4.5, Dave 2026-08-19: "still way too difficult to move things around")

1. EVERY EVENT IS MOVABLE, INCLUDING REPEATING ONES. Repeating events used to be excluded from every quick action, which is exactly why "locked in" things felt welded to the calendar. Moving a SERIES by accident is the danger; moving ONE DAY of it is not. A move on a repeating event splits that occurrence off (addExdate + a standalone copy), says "just today" in the toast, and leaves the series untouched.
2. MOVEMENT GOES BOTH WAYS. Until this pass nothing in the app could move an event EARLIER: every control only pushed later. The rail is −15m · +15m · +1h · (Tomorrow, or Skip today when repeating).
3. SKIP IS NOT DELETE. A repeating thing you are not doing today gets skipped for the day from the row itself; the series never notices, and Undo restores it.
4. THE CATEGORY BAR: every event row on every surface (Schedule day list, Today's Your Day, Today's Tomorrow) carries a 4px category-colored bar at its left. The dot on the meta line stays because it carries the NAME; the bar carries the signal you read without reading. A new event row without the bar is a bug.
5. TAP THE TIME, CHANGE THE TIME. The time on a row is its own control and opens a time input in place. Changing when something happens must never cost the whole editor.
6. EVERY MOVE IS UNDOABLE. Shift, move-to, skip, push-to-tomorrow: each returns one Undo that restores the exact prior state, including un-splitting a repeating occurrence. Moving things is only relaxing if getting it wrong is free.

## Q. Reminders (V4.6, Dave 2026-08-19: "taking meds should just be a set reminder")

1. A REMINDER IS NOT A TASK. It rides the task entity for storage (the bill trick, no registry migration), but behaviourally it is its own thing: it never enters a task list, never enters Up Next, never counts toward the day, and is never "overdue". Presence of `reminder` is the one switch every carve-out checks, filtered at `partition()` and `rankOpen()`.
2. DONE IS DERIVED, NEVER STORED. A reminder holds the last date it was ticked; done means that date is today. Nothing runs at midnight, no job resets anything, and a device asleep for three days wakes showing the truth. A stored boolean would need a resetter, and a resetter that never runs is how a med tracker silently lies.
3. MISSED IS NOT LATE. A reminder whose time has passed marks its TIME, never the row, never red, never a count, and never a second notice card. It is information, not an accusation. **AMENDED 2026-09-26 (Dave's pick, the pass-off): Today's strip shows the next 3 upcoming by time, then ONE red "N Missed" row that opens a Missed sheet where each reminder is ticked off in one tap, with Undo. That row is the one place a missed reminder appears on Today (no Heads Up card for it); still never a row per missed reminder, still never "overdue".**
4. ONE PLACE PER SCREEN. The strip is the reminder surface on Today. A missed reminder does NOT also get a Heads Up card: the same item twice on one screen is the floating-notification problem this app just spent a round removing.
5. TWO TAPS TO MAKE ONE: name, time, cadence. No category, no duration, no end date, no project. Every field the task sheet has and this one does not is deliberate.
6. SNOOZE IS SAME-DAY ONLY, stored with its date and clamped inside the day, so last night's snooze cannot move this morning's ping.
7. THE CALENDAR HANDOFF (Dave 2026-08-19: "whatever you can within the iOS"). A web app cannot fire its own alarm: the Notification Triggers API was abandoned and ships in no browser, and iOS web push needs a Home Screen install plus a server awake at the right minute. So JARVIS does not pretend. It says so in plain words on the reminder sheet and hands the job to the scheduler already on the phone: an iCalendar file with an RRULE and a VALARM, which iOS fires forever, offline, with JARVIS closed. Times are FLOATING (no Z, no TZID) so 8am meds stay 8am in a new timezone. UIDs are stable so re-adding updates instead of duplicating. Every reminder ships in ONE file so adding them all is one tap.
8. NEVER LET A REMINDER LOOK LIKE IT WILL PING WHEN IT WILL NOT. Any surface that creates a reminder must either deliver the alert or say, in the same breath, that it cannot and offer the thing that can.

## R. The Notice Law (V4.7, A1 approved by Dave 2026-08-20)

Every card in Heads Up is built ONE way. This exists because the stream had drifted into nine shapes: promo cards with two pills, plain rows with a chevron, a suggestion row with a corner ×, and a money line with nothing at all.

1. THE ANATOMY: colored glyph, the words, and EXACTLY ONE control on the visible line. The control is a `.pill-act` when the notice does something, or a `.chev` when the whole row opens a screen. Nothing else sits on that line, ever.
2. DISMISS IS A SWIPE. The corner × is gone app-wide, enforced by law test (`no card carries a corner dismiss`). On a one-row card the corner and the row's right edge are the same place; two tap targets stacked on each other is worse than ugly, it makes you hit the wrong one.
3. THE SECOND PATH RIDES THE SWIPE. When a notice genuinely offers two choices (Still Good / Change It, Undo / Set Aside), the primary is the one you can see and tap without deciding. The alternate sits on the reveal beside Dismiss.
4. NO DEAD ENDS. A notice with no control is a statement you can only read. The bill card got Mark Paid for exactly this reason. If JARVIS is going to interrupt, it brings the way out with it.
5. THE CARD IS OPAQUE AND ABOVE ITS OWN REVEAL (`z-index: 1`, solid `--surface-1`). The glass `.card` is translucent; without this the hidden Dismiss button prints straight through the row and reads as two labels on one target.
6. TITLES GET TWO LINES. "Complete Your Enrollment" truncated to "Complete Your Enr..." throws away the one thing the card exists to say. A second line is cheaper than a card he has to open to understand.
7. ONE COMPONENT, `today/NoticeCard.tsx`. A notice hand-built out of divs is a review-blocking violation; that is how the drift happened the first time.

## S. Email on the Home Page (V4.7, Dave 2026-08-20: "it serves absolutely no purpose")

He was right. "14 emails need you → Deal with it here" was a number and a link to somewhere else. It told him he was behind and then made him travel to find out what about. A guilt counter, not a feature.

1. THE COUNT IS NOT THE HEADLINE. It survives as a footnote at the bottom of the stream ("5 More Emails in Your Inbox · Nothing in there is urgent") and nowhere else.
2. FOUR DIFFERENT JOBS, NEVER THE SAME JOB THREE TIMES. `deadline` (a sender named a date and the date is now → Add Task) · `reply` (the single thread that most needs an answer → Reply) · `promised` (something HE said he would do, in his own sent mail → Add Task) · `nudge` (someone who owes HIM, and has for days → Nudge). One of each before a second of any.
3. TWO OF THE FOUR FINISH ON TODAY. Add Task writes the task and the card clears. No navigation, no inbox, no second decision. The other two open EXACTLY the thread, never the inbox he would then have to search.
4. NOTHING IS INVENTED. Deadlines come from what the sender wrote (`by`, never a guess), promises from his own outgoing words, waits from a thread whose last message is his. An unreadable AI reply means no notice, not a fabricated one.
5. TODAY NEVER WAITS ON THE NETWORK. The Email tab leaves a snapshot behind; Today reads it instantly. A snapshot older than 36 hours is dropped rather than shown as current.
6. DISMISSALS LAST THE DAY, NOT FOREVER. A swiped notice is "not now", and the email is still sitting there tomorrow.
7. THE PROMISE SWEEP is the half the commitment catcher could not reach: promises made in the Gmail web client, on his phone, or before JARVIS existed. One capped AI pass, and only when new mail has actually gone out since the last one.

## T. The Number-Lead Capital (V4.7, Dave 2026-08-20, caught on "14 emails need you")

1. When a number leads a line, the first word behind it that can carry a capital gets one. `14 Emails Need You`, `55 Days · No reply`, `3 More in Anytime`.
2. ONE EXCEPTION: a small connecting word sitting BETWEEN two numbers is part of a compound quantity, not a sentence start. `2 of 5 Done`, not `2 Of 5 done`.
3. MEASUREMENTS ARE EXEMPT. `135 kg × 8` stays lowercase; a capitalized unit is wrong, not stylish. **SUPERSEDED 2026-09-26 (Dave's pick, the pass-off: "45 min v 45 Min"): units follow H2's whole rule. `135 Kg × 8`, `20 Lb × 10`, `45 Min`, `+30 Sec`. Only a compact clock or count keeps its shape (`3h 30m`, `1:32:05`, `10x`), and hours always take the compact form (`1h 30m`, never `1 Hr 30 Min`).**
4. The rule lives in `shared/casing.ts` and is applied by the STRING BUILDERS, never at render. Magic in a wrapper component cannot be tested and drifts the moment the same string renders somewhere else. Enforced by law test.

## U. Plan My Day (V4.8, Dave 2026-08-20: "look at how limited this still is")

Three things in it were plainly broken, and the rest made him do the planner's job.

**The bugs.**

1. IT LIED ABOUT WHICH DAY IT WAS PLANNING. The eyebrow and the question were hardcoded to today while every input behind them flipped to tomorrow, so Plan Tomorrow at 10:54 PM offered a 1 PM slot and read as a bug. The sheet is now TOLD which day it is filling (`date`, `dayLabel`, `target`) and says so, and Today/Tomorrow is a visible control in the sheet rather than hidden state chosen a screen earlier.
2. FIVE ROUTINE ROWS BECAME ONE. Three of them existed to say when he eats. The fold names the focus zone and summarises the rest; the detail is one tap away.
3. THE PLAN HE ALREADY MADE WAS INVISIBLE. The list correctly drops anything already scheduled and said nothing about it, so a planned day looked like an empty one. `alreadyPlanned` names them.

**The laws.**

4. THE SHEET SAYS HOW FULL THE DAY IS, BEFORE HE COMMITS. Open minutes, picked minutes, and the over-run, derived from the same inputs the planner used so the number can never disagree with the plan. A focus block counts as OPEN (it is where picks are meant to go) and meals count as open (saying "you have no time" because dinner exists is a lie).
5. WHEN IT DOES NOT FIT, IT SAYS SO WHERE THE PICKING HAPPENS, with the fix in the same breath. It used to appear as grey text at the very bottom after the damage was done. Dropping takes the LAST picks, never the first: pick order is priority order everywhere else in this sheet.
6. NO STAT WITHOUT A HANDLE. "Lately · 2 of 7 picks done same-day" told him he was failing, directly above the thing he was about to fail at again. The same measurement pointed forward is a setting: "You Finish About Two a Day · Want me to plan for two?"
7. THE PRIMARY IS NEVER A CHORE. It said "Pick your tasks", which is the app telling him to do the work it exists to do. Nothing picked now means one tap plans the whole day: **Plan It For Me** selects, sizes, orders and places, then hands back Accept / Change It. The old AI button only estimated LENGTHS for tasks already picked by hand, and picking is the hard part.
8. SILENT INTELLIGENCE READS AS NO INTELLIGENCE. The planner has always used his chronotype and peak window without ever saying so. It says so now.
9. ONE PICK SHOWS ITS CONTROLS AT A TIME. Length chips plus a time field under every pick turned three picks into six hundred pixels of chrome. Tapping the row picks or unpicks (one tap either way, so "no, not that one" never costs two); tapping the time chip opens that pick's controls.
10. UTILITY CONTROLS SIT BELOW THE LIST. Above it, Done By and Add pushed the actual tasks off the bottom of a 390px phone: a planning sheet whose main job you had to scroll to reach.
11. LENGTH IS CHIPS, NOT A STEPPER (45m to 2h was five taps), and the chips WRAP rather than scroll. The live number shows only when no chip can say it, since a learned or AI length is any number of minutes.
12. A THREE-HOUR TASK IS NOT A THREE-HOUR SITTING. Anything past two hours is offered as two sittings; the split rides synthetic ids (`taskId#2`) and collapses back to the real id at commit, so it adds no new placement path.
13. A DAY THAT WORKED CAN BE REUSED, RHYTHM ONLY. Shapes are recorded at COMMIT from the blocks that actually committed. "Worked" means MEASURED: only a day whose own outcomes say every pick landed is offered as one that worked; anything else is offered by its weekday and named as such. `plan.outcome` now carries its day so this can be asked at all.
14. PICK BY FEEL. Something Quick, The Hard One, Moves a Goal. Deterministic (tapping twice is not a slot machine), never returns something already picked, and a button that would do nothing is not shown.
15. A DEAD DAY SAYS SO. Under an hour left and the sheet stops asking "what fits today?" and points at tomorrow.
16. A REMINDER IS NEVER A PLAN CANDIDATE (catalog Q1, violated here since reminders shipped). "Morning Meds" sat under Anytime asking for a 45-minute block. Now enforced by law test across every list that offers work.

## V. Email, Everything (V4.9, Dave 2026-08-20: "build all of it")

U1–U5 and N1–N15. Fifteen pure modules, 71 tests. The laws that govern them:

**On the card.** U1 drafts the reply in his voice ON the card, editable in place, sent from there: a draft you cannot change is a draft you have to leave the page to fix. U2 reuses the quick replies the Email tab already generated (never a second AI call for an answer we own); each chip is a WHOLE reply, capped at three, and a chip that asks HIM something is dropped because he cannot send that blind. U3 nudges the same way, deriving the recipient from who the last message was addressed to, never assuming, or the follow-up goes to himself. U4 snoozes to a TIME: same-day only, clamped inside the day, never offering a time that has passed. U5 says what the whole inbox IS from what the app actually knows, never characterising what senders "want".

**Every failure path is the same.** No account, no thread, or an unusable model reply all end with the card saying so and opening the thread. Nothing is ever fabricated over his name; a refusal or an over-long answer is treated as no draft at all.

1. NOTHING IS INVENTED, ANYWHERE. Meeting times come from what the sender wrote (N1). Money never comes from a filename (N2/N6). A quote is refused unless it is verbatim in what he actually sent (N11). Deadlines, promises and waits are all derived. An unreadable answer produces nothing, never a guess.
2. ONE AUTO-SEND, MAXIMUM GUARDS. N8 is the only thing in this app that sends without a tap. Every gate lives in one function so "should this send" is one answer with one reason: off by default, VIPs only, once per person per focus block, never a machine, never himself, never a thread he already answered. The body is deterministic and names a real time he is back, because a model improvising over his name while he is not looking is not a feature.
3. ORDER MATTERS WHEN TWO WRITES CAN DISAGREE. N1 writes the CALENDAR before it sends the reply: an accepted invitation with nothing in the diary is the failure the feature exists to remove, and a booked slot with an unsent reply is recoverable.
4. BULK ACTIONS EARN TRUST BY WHAT THEY REFUSE. The Sunday close (N14) never sweeps needs-you, whatever its age; never sweeps a VIP; and never sweeps UNSORTED mail, because not having read something is not evidence about it. It archives, never deletes, and its receipt names senders so it is checkable rather than a number to trust.
5. NEVER CLAIM IT WORKED. The unsubscribe sweep (N9) says "asked them to stop", because some senders ignore the header and a false receipt is worse than no receipt. mailto is sent; https is OPENED, since without List-Unsubscribe-Post a URL may be a page needing a click.
6. THE TONE ESCALATES; THE BLAME NEVER DOES. The ladder (N13) climbs on the derived wait and on nudges actually SENT, so it cannot be gamed. No rung may reference the history of the request. The last rung changes CHANNEL rather than raising its voice: three ignored emails is evidence email is not working.
7. COLLAPSING IS PRESENTATION, NEVER FILING. N5 groups only NOISE, never anything needing him, and expanding shows exactly the rows that were always there.
8. A LINK IS A VIEW, NOT A MUTATION. N7 writes nothing to Gmail and nothing to the project, so unlinking leaves no trace. One home per thread.
9. NEVER READ A BODY ALOUD. N12 speaks senders and gists only: a private message read out in a car with other people in it is a real harm, and nothing here is worth that.
10. OFFER ONLY WHAT HE ALREADY HAS. N15 points at a file he owns, by name, and never attaches anything itself.
11. ASK ONCE. Stale drafts (N10), sweep senders (N9), tossed senders, and netted threads are each offered exactly once, ever. A daily reminder about the same unsent email is nagging, and nagging is what this app removes.
12. EXPENSIVE PASSES ARE GATED ON CHEAP EVIDENCE. N1 runs only on mail that needs him, only on words a proposal actually uses, at most twice per load. The promise sweep runs only when new mail has gone out. Almost no mail proposes a time, and the mail that does always says so.

## W. The Action Model (V4.10, Dave 2026-08-21: "the email buttons are not working properly they will all say the exact same action")

The rule that produced the bug: a button's words came from HOW LONG the thread had waited. Every thread in a real inbox is weeks old, so every row reached the top rung and four rows wore one button. Renaming the top rung split nothing, because the input was wrong, not the labels.

**W1. THE ASK DECIDES THE ACTION; THE WAIT DECIDES THE TONE.** What you are owed is the only question with different answers per row. The wait is real information, so it survives, applied to the DRAFT instead of the label. Five asks: money owed, goods gone wrong, they named a channel, a plain answer, and nothing at all.

**W2. A LABEL MAY ONLY PROMISE WHAT THE HANDLER PERFORMS.** Restated from the day "Try Calling" opened a compose window. Extended 2026-08-21 to the whole list: Call needs a stored number, Text needs the same number, Add as Task needs a task service, Add as Bill needs an amount the sender actually wrote, Block Time For It needs a real free slot. An action whose handler is missing is not offered. Enforced by a law test that walks every ask, tone, and option and fails on any key with no case behind it.

**W3. TWO BUTTONS NEVER DO ONE THING.** Stop Tracking and Mark Handled both take a row off the list without touching the mail. They may never appear together; that is the original complaint wearing new words.

**W4. ONE BUTTON PER ROW, THE REST ONE SWIPE AWAY.** The payoff of W1 is that reading four buttons replaces reading four emails, and that only holds at one button per row. Everything else the thread could become lives in the More Moves sheet on the swipe. Every sheet row states what the tap DOES underneath what it says: a list of verbs with no consequences attached is a quiz, and a quiz gets closed.

**W5. THE REASON IS SAID ONCE, BY THE SECTION.** A sentence true of every row belongs to the band, never repeated down the rows.

**W6. A SWIPE REVEALS THE OUTER SLOT FIRST.** 88px per action, filled from `right:0` outward. A one-action reveal must use `right:0`; a button parked at `right:88px` behind an 88px reveal is invisible, which is exactly what happened to Let It Go for its whole life on the device. Geometry is verifiable, so it gets verified in a browser, not reasoned about.

**W7. ROUTING AROUND SOMEBODY STARTS A NEW CONVERSATION.** Ask X Instead composes to the colleague OUTSIDE the old thread. Threading it would drop them into a chain they were never part of and show the silent person the whole history. Offered only when we know exactly one other person at that domain, and never on a free mail domain, because everyone at gmail.com is not a colleague of everyone else at gmail.com.

## X. The Capsule Law (V4.11, Dave 2026-08-22: "buttons need to look like buttons not text")

**X2 (cleanup, same day).** The row pill (.pill-act) joins the capsule: O.5's outline is superseded. Outlined pills beside filled capsules read as two systems fighting on one screen (Dave's 2:31 AM screenshot). O.5's original sin was an ACCENT wash whose hue drifted brown beside brand red; the capsule's press-neutral fill cannot. One button language, no exceptions but the section-head See All.

**Z4 (cleanup, same day).** Three placement rules learned from the first deployed stream: the DAY DRAFT is a commitment, not a notice -- it renders above Heads Up and never ranks; rankStream re-forms only NoticeCards (custom members keep their shape); the Noticed insight is the receipt tier's whisper -- one quiet line, the card only on tap. And two form rules: the headliner owns its padding (the classic form's inner .row carried the card inset; a new form must bring its own), and in a verb row THE FACT OWNS THE LINE (sub shrinks 100x faster to a 52px floor before the fact may ellipsize).

A button is a SHAPE, never bare words. Filled red for the one primary per screen (unchanged); the Apple Music capsule -- dim fill, red label -- for every other action; the faintest fill and a gray label for the quiet tier. Bare-text buttons cease to exist as a category. The one sanctioned exception: the section-head trailing link (See All in an sh2), because Apple Music itself writes that as text. Enforced centrally: .row-act, .quiet-action, .note-fix, and the bare .btn-sm are capsules BY CLASS, so a producer cannot opt out by accident. (The bare .btn-sm had been riding --accent-chip, which O.5 made transparent; that collateral is what put floating words on Dave's screenshots.)

## Y. The Icon Law (V4.11, Dave 2026-08-22)

Two axes, one rule. COLOR SAYS WHOSE IT IS: JARVIS red for the app's own features, the category's color for the user's content. SHAPE SAYS WHERE IT LIVES: filled in nav lists (the brand rows' filled glyphs; a category becomes a color disc with a white glyph -- .lib-disc), bare outlined glyphs inside cards and containers. A nav list never shows an outline; a card interior never shows a tile.

## Z. The Stream (V4.11, Law 3E: "form follows decision")

A notice's SHAPE is earned by the decision it carries, and the STREAM decides form, never the producer:

- **THE HEADLINER.** Exactly one per visit: the highest-weight notice, big type (.hl-title), its verbs as real capsules on their own line, alt visible beside the primary. No leading glyph: at that size the words are the identity.
- **VERB ROWS.** Every other actionable notice: ONE line, fact plus capsule (.notice-vrow). A row is a fact wearing its verb, not a paragraph wearing a pill. Tapping the body expands to the full card where there is more (chips, a draft, an alt); a row with only an opener opens.
- **THE RECEIPT LINE.** A notice that asks nothing collapses to one quiet line (.receipt-line). Facts without decisions do not get furniture.

Weights are bands, and the bands are doctrine: FAILING (90) beats WAITING (70) beats NEW (50) beats RESUME (40). Ties keep the producer's order. rankStream is pure and law-tested.

**Z2. THE QUIET LINE.** Words whisper, data pops: subs render words small and dim, every datum bright and tabular in the app's time face (.qd), units fused to their figure (59d, 6/17, 9h -- never "59 days"). Heat (amber .qd-warm, red .qd-hot) lands on the DATA only, and only when the producer's own thresholds say so; presentation never invents a threshold. The band explainer sentence is dead as a genre: a sentence true of the rows belongs to the rows.

**Z3. THE CARD GRAMMAR** (under all forms). The title names the thing. The sub is evidence: one fragment, one dot-break, numbers first. The BUTTON carries the verdict -- copy never explains what the verb already says ("usually means it is too big" died for Break It Down).

## L2. Light, The Second Sun (V4.12, Dave 2026-08-22: "the visual quality of the light version is awful... make it better looking than the dark version")

Light is its OWN system, never a washed inversion of dark. Dark buys depth with OLED black; light buys it with PAPER AND LIFT:

- Ground: cool paper (#EEEEF3), one step deeper than iOS default, so white cards separate without borders. CARDS CARRY NO BORDER IN LIGHT -- border plus shadow was mud; elevation does the separating.
- Elevation is two layers everywhere: a tight contact shadow that draws the edge plus a soft ambient that lifts (--shadow-card), and a stronger --shadow-float for chrome that hovers (the capture bar and its siblings are white instruments, never gray-on-gray).
- The hero keeps its weather in daylight: warm sunrise wash mornings, indigo evenings ([data-theme=light] .hero-*).
- Press fills are 8/13 percent: a capsule must unmistakably have a body on page AND card, and the red label still clears 4.5:1 on it.
- Library full-bleed rows share a WHITE SHEET (.lib-row/.task-row on surface-1): iOS grouped tables, paper showing between sections.
- Selection steel in daylight is a RAISED WHITE PILL (lift, not ink). The neutral-selection doctrine of 2026-08-02 stands; only the rendering changes per theme.
- The measured text ramp (contrast audit) is untouched; prefers-contrast: more remains the boost contract.

**L2.X capsule backstop (both themes).** The BASE .btn is a capsule (press fill, tint label): a button that forgets its variant fails safe instead of rendering naked words. Discovered because five did.

## L3. Daylight (V4.13, Dave 2026-08-22: "dull and depressing... hard to read... quality looks poor" -> picked Daylight from the four-option round)

The Second Sun's architecture stands (paper ground, borderless white cards, two-layer lift, white-sheet rows, raised-white selection). What died was its COLOR: everything gray-on-gray. Daylight replaces gray with tint:

- Ground brightens to #F3F4F9 (surface-3 #F1F2F7). Gray-blue #EEEEF3 read overcast on the phone.
- ACTIONS WEAR THE BRAND. Every capsule that is not primary/danger/deliberately-neutral is the iOS tinted-button form: rgba(204,5,27,0.085) wash, #B80417 label (5.5:1 on the wash, 6.9:1 on card). Gray fill + red text was iOS's DISABLED grammar repeated forty times a screen. The light override of bare .btn-sm must match the capsule backstop's :not() chain -- `.btn-sm:not(.btn-primary):not(.btn-danger):not(.btn-secondary)` -- or Plan My Day, Not Today and Edit silently keep the gray (proven in preview).
- KICKERS ARE CHIPS. `.eyebrow[class*="cat-fg-"]` takes a chip of its own colour: `color-mix(in srgb, currentColor 18%, transparent)` behind the cat-tx ink (18%, raised from the first pass's 12% for parity with dark's vibrancy). The hue does the identifying, the ink only has to be legible; the only cure for the yellow family, where no legal ink can be vivid.
- The light cat-tx palette is derived CHROMA-FIRST, against the CHIP (parity pass 2026-08-22): each hue held at max saturation, then darkened until it clears 4.6:1 on its OWN 18% chip as rendered over the page -- the chip, being darker than the page, is the worst surface a kicker sits on, and the first vivid set quietly read 3.9-4.3 there while passing the page check. The palette law now computes ink-on-own-chip with the same mix formula. Light ink cannot glow like dark's luminous text: the CHIP carries the vibrancy, the INK carries the weight.
- Light tx-3 rises 0.60 -> 0.72 (his "hard to read" was 3.4:1 subs; 0.72 is the smallest alpha clearing 4.5:1 on page and card as measured BLENDS). prefers-contrast: more still boosts to 0.75; the ramp order is preserved.
- Mail glyphs in light wear the brand (#C7001A), never the dark theme's purple.
- Card and float shadows deepen one notch (ambient 0.09 / 0.13, float spread 16/36) so white lifts off the brighter ground.
- Hero washes strengthen (0.14 lead) so the daypart weather survives the brighter page.
- MAIL NOTICES ARE ALWAYS THE STACKED CARD FORM, never the one-line verb row: a sender is any length the world chooses; the vrow's one-line contract is for short fused data subs only (laws.test.ts pins it).

## L4. Light red, and glyphs are not text (V4.14, Dave 2026-08-22: "the yellow in some spots it's terrible and the red still isn't Jarvis red")

**GLYPHS ARE CHROME, NOT TEXT** (the 08-21 law, now enforced in light too). An icon carries no words, so it is held to the **3:1 non-text bar**, never 4.5:1. Icons were inheriting `--cat-tx-*`, the contrast-darkened TEXT ink, and arriving as mud: the Today chevrons and the Checklist document icon photographed as olive. Glyphs now take their own `--cat-ic-*` set, applied to `.row-glyph` and `.lib-ico` in light. **Fifteen of the twenty-four keep Apple's light fill EXACTLY**; only the nine that miss 3:1 on the page are darkened, and only to the bar. Yellow: `#805400` (text ink) -> `#A78600` (glyph ink).

**KICKER CHIPS MIX THE FILL, NOT THE INK.** `color-mix(... currentColor 18% ...)` washed the already-darkened ink, so a MONEY chip was olive text on an olive wash. Each chip is now `color-mix(in srgb, var(--cat-{slot}) 18%, transparent)` -- the vivid Apple fill -- which also makes the chip LIGHTER, leaving the ink room to stay saturated. The palette law computes the pair from the fill.

**ONE LIGHT RED.** Light was carrying three unrelated reds (`#E2051E` fills, `#CC051B` tint, `#B80417` capsule labels), two of them Music-hue rather than brand-hue: exactly the muddying the one-red law exists to stop. Now one: **`#DA0012`**, the brand hue taken down only as far as the worst surface red text actually meets (the tinted capsule, 4.52:1), leaving 4.79:1 on the page, 5.26:1 on a white card, and 5.26:1 carrying white where it is a fill.

**RED IS ROUTED BY JOB, NOT FLATTENED.** Red text cannot be brighter than `#DA0012` on a light ground -- the red channel alone puts `#FF2B3C` at 3.38:1 on the page -- but that is a limit on LETTERING, not on the brand. Anything with no words in or on it takes the real `#FF2B3C` under the 3:1 bar: mail glyphs, and the wordmark J (a logotype, which WCAG exempts from the text bar outright, and the most identity-carrying red on the screen). The purple slot drawn as a GLYPH means "JARVIS's own, not a user category" (mail notices, free-standing goals) and wears the brand red in light; purple as a category kicker stays purple.

## L5. Light wears the filled glyph (V4.15, Dave 2026-08-22: "on the light version filled in icons look MUCH better. Can we fill those in exclusively on the light version?")

**EVERY ICON SHIPS AS A PAIR.** `shared/icons.tsx` exports each icon as the lucide OUTLINE the app already used plus Phosphor's FILL-weight twin, and the stylesheet shows exactly one: `.ic-fill` is hidden by default, and `[data-theme="light"]` hides `.ic-out` instead. A stroke icon still may never be filled by CSS (the compass-blob ban of 2026-08-18 stands) -- a filled glyph is a different, professionally drawn shape, which is why the twin exists.

**DARK IS UNCHANGED BY CONSTRUCTION, NOT BY DISCIPLINE.** Because the outline rendered in dark is still the same lucide drawing, dark cannot drift when light changes. Verified by pixel-diffing the dark Tasks screen before and after: zero changed pixels.

**ONE ICON DOOR.** No file imports `lucide-react` except `shared/icons.tsx` (law-tested). An icon imported directly would have no filled twin and would simply vanish in light, since the stylesheet hides `.ic-out` there.

**HAND-DRAWN GLYPHS ARE PAIRED TOO.** Not every icon came from a library: 43 shapes were drawn inline as raw SVG and were invisible to the icon pairing, so they would have stayed outline in light while everything around them filled. The 24 that NAME a thing now live in `shared/glyphs.tsx`, where the OUTLINE half is the exact markup that was already in the file, character for character, so dark cannot move. A ratchet law pins the remaining inline count: it may fall, never rise.

**AMENDED 2026-09-26 (Dave's pass-off, item 3): THE GOAL MARK IS ONE SHAPE IN BOTH THEMES.** Dave: "the goals icon should have its middle circle filled with colour." `TargetGlyph` and `GoalMark` (`shared/glyphs.tsx`) are a ring with a solid centre disc, drawn once and worn in dark and light alike, a named exception to the pair rule above. The filled Phosphor target that light used to swap in was a different shape (rings and a dart), and a goal has to look like the same thing on both sides of the switch. The disc is drawn (a `fill` on its own circle), never a CSS fill on the ring, so the compass-blob ban stands.

**FILL IS FOR NOUNS; CONTROLS STAY OUTLINE IN BOTH THEMES.** A glyph that NAMES a thing fills (house, envelope, wallet, calendar, brain). A control is operated WITH, and the fill weight turns those into blobs: a filled magnifier is a disc, a filled "..." is a badge, a filled chevron is a triangle. Apple never fills them either. The outline-always set is the navigation and manipulation controls (search, ellipsis, chevrons, plus, X, check, arrows, send, paperclip, trash, drag handle) plus the note editor's formatting marks (bold, italic, heading, lists, table, link), and it is law-tested on the six most visible.

## BP1. The Honesty Pass (V4.16, Dave's picks 6, 8, 9, 10, 11, 19, 30, approved 2026-08-22)

Wave one of the Bigger Picture rebuild. Every rule here is the same doctrine the rest of the app already follows, finally applied one tier up.

**A SECTION HEAD IS A CLAIM ABOUT REALITY.** "Moving Now" counted projects whose typed `status` said active while the list under it rendered every project, so the head read 5 over 7 rows and a card saying "Nothing is moving here" sat inside a section called Moving. Sections are now derived by `bucketOf`: **Moving, Stalled, Not Started, Done**, read from real task completion. An empty section does not render. Law-tested: the page may not section by a typed status.

**THE NEXT MOVE LEADS.** A project row opens with "Next: Call Ridgeline" and the counts become the evidence beneath it. A status word never outranks the move it is hiding.

**FINISHED WORK IS CAUGHT ON OPEN, NOT ONLY ON TICK.** `clearsProject` already existed in shared/completion.ts and only ran at the instant of a completion, so a project finished any other way stayed open forever. A row whose work is done and whose record is not now carries **Close It** in place of its chevron, writing the same status and firing the same payoff as the detail page.

**GOALS ORDER BY WHAT IS TRUE.** They sorted by an `order` field nothing ever set, so the tiebreaker was the title and the list ran A to Z. Now: live work first, nearest to finishing leads, goals with nothing to measure follow, finished goals sink.

**THE PAGE OFFERS WHAT IS AVAILABLE.** Mark Achieved was the red primary on a goal with no projects, no tasks and no measure. Now the offer follows the evidence: nothing under it offers **Add a Project**; work all done asks **All Work Done, Finish It**; work outstanding drops Mark Achieved to the quiet tier. Never assert a claim the numbers cannot make.

**ONE WORD FOR ONE THING.** The project page said Steps, the Tasks tab said Tasks, for the same records. It is Tasks on every surface a reader sees; prop names may keep `step`. Law-tested.

**SPACING IS INHERITED, NEVER INVENTED.** This wave adds no new spacing: every section uses the existing `.sh2` head and `.list-flat` body, every action an existing capsule class. A wave that needs new rhythm must say why in the catalog first.

## BP2. Architecture C, the goal that can see (V4.17, Dave's pick C, built 2026-08-24)

**AMENDED 2026-09-26 (Dave's pick, the pass-off: "Pick any goal").** A task reaches a goal by a THIRD route: its own pick. The task sheet's Goal row is a real menu: with no project it lists the live goals and saves `TaskData.goalId`; with a project it shows the project's goal and opens the Project menu, and the project's goal wins (a task never claims two goals; `bigger/reach.ts goalIdsForTask`). All five WHERE rows (Area, Person, Project, Goal, Event) render on every screen that opens the sheet, through one shared links builder (`shared/sheetLinks.ts`); the `sheetFields` law no longer exempts personId or eventId.

**A GOAL REACHES ITS WORK TWO WAYS.** FILED, through a project pointing at it. TAGGED, through the categories the goal watches, with no filing at all. Dave picked "both: tags by default, attach projects when big enough." Before this, everything pointed DOWN and nothing pointed up, so a task could not say what it was for and a goal whose work was never filed looked idle while he was doing it.

**A TAG NEVER FEEDS `done/total`.** A tag is a saved filter, not a scoreboard. An ordinary task carries no completion date (only bills and recurring tasks stamp `lastDone`), so a goal tagged Health on Tuesday would inherit every Health task ever closed and open at "312 of 400 done, 78%" the day it was born: true about the tag, a lie about the goal. Filed work speaks in **fractions** because it has a real denominator; tagged work speaks in **open counts** because it does not. Law-tested by running the function, not by grepping it.

**A WATCH LIST IS NOT A MOVE.** Picking areas on a goal refiles nothing and copies nothing. The tasks under "From Your Areas" are the same records the Tasks tab renders; ticking one there finishes it everywhere.

**TAGS ARE THE DEFAULT WAY IN.** An empty goal is offered **Choose Its Areas**, not Add a Project. Naming two areas usually fills a goal instantly from work that already exists; creating a project is the move for work big enough to need a plan.

**A NARROW TAG OR NONE.** A watch list only says something true if the category means what the goal means. Tagging "Weekly date night" with a Family category that is mostly the kids' sport makes the app claim a call to a sports field moves date night. The demo seed carries this rule deliberately: three goals tagged where the mapping is honest, two carrying nothing.

## BP3. The home page looks up (V4.18, Dave's picks 1, 2, 3, 4, 5, 29, 31, built 2026-08-24)

Dave: "it's the mother of tasks so why does it feel [absent] at all?" Because Today never once said the word goal. Every number on the home screen counted work by SHAPE.

**THE HERO COUNTS WHAT MATTERS, NOT ONLY WHAT IS DUE.** A fourth day pill, in the purple a goal wears everywhere else: **"5 move a goal"**, landing on the Bigger Picture. Absent on a day that moves nothing, which is a fact, not a scolding.

**NOW SAYS WHAT IT MOVES.** The gap offer's second segment was "Fits this gap", which is the card's own premise restated. When the task points at a goal, that slot carries the goal instead. Two dot segments, never three: a third wraps at 390px.

**LINEAGE ONLY WHEN IT MATTERS (pick 31).** "Moves Ship the App Store Launch" under a task called "Ship the App Store Launch" is furniture. The line renders only when the goal names something the task does not. Law-tested.

**A FINISHED THING SURFACES WHERE HE IS (pick 2).** Wave one taught the Bigger Picture to offer Close It. That only helps on a page he has no reason to open. The offer now also rides Today, for every way a project reaches the end that the tick-time toast misses.

**THE GOAL NOTHING TODAY TOUCHES (pick 3).** One card, quietest weight: a live goal with open work that nothing on today's plate points at, with its arithmetic under it ("3 Open · Nothing today moves it"). Silent when the day already covers every goal. Waved off, it stays quiet three days.

**THE END OF THE DAY SAYS WHAT MOVED (pick 4).** "13 Done today · Moved 2 goals". Time Sense evidence is device-local, so this speaks only about completions it saw and never claims a goal did not move.

**THE NOTICED LINE IS OFF TODAY (pick 29).** An insight is the least urgent thing the app can say and it was taking a line on the busiest screen. Not deleted: the same offer lives on What JARVIS Knows, which is the page about what JARVIS has noticed.

**A PINNED CARD IS NOT A PROMOTION.** The stream still owns the headliner, which is the only real promotion. A producer may pin the CARD form, and only for the reason the mail law already established: a title that is USER CONTENT is any length the world chooses. On the row form the goal nudge rendered "Run three ti..." and, because a row's sub yields whole or not at all, the evidence line vanished with it. A pinned card can still be outranked, dismissed, and beaten to the headline. It just is not shredded.

**A GLYPH RULE IS SCOPED TO ITS GLYPH.** The light theme's "purple row glyph wears the brand red" rule was written for one mail notice and keyed on the shared purple class, so it caught every purple row glyph in the app and landed the goal nudge in brand red: under the icon law that means "JARVIS's own feature", and a goal is the user's content. Mail opts in by name (`.mail-glyph`) now.

**EVERY DAY PILL DECLARES ITS LIGHT INK.** The pills are the palette colour on a 16% tint of themselves, which composites near-black in dark and to a pale wash in light. Sky once measured 1.6:1 there. A pill without a `[data-theme="light"]` ink is now a failing test, not a sweep finding.

**THE INVISIBLE BAR.** Found while wiring C: `.proj-detail-hero` is a column flexbox with `align-items: center`, so `.bp-bar`, a block with no intrinsic width, measured 0px. Both bars that card can show, task progress and the Money v1 savings bar, had rendered as a 4px-tall nothing since the card was written.

## BP4. A goal with a finish line (V4.19, Dave's picks 13, 14, 15, 17, built 2026-08-24)

**A GOAL KNOWS WHAT DONE MEANS.** "Run three times a week" had no idea what three, or a week, referred to. Four finish lines, each DERIVED from evidence the app already holds: **count** (a number of things done), **cadence** (N times per week or month, counted from Time Sense completions inside the window), **projects** (every project under it closed), and **amount** (Money v1's dollar target, older than this and left where it is). The bar tracks the MEASURE once one exists; the task fractions become the machinery underneath.

**A COUNT COUNTS FORWARD.** Setting a count stamps the day. Tagged completions count from that day on; filed completions count in full, because filing is deliberate. Without the stamp, "read 12 books" on a goal watching Reading opens at 40 of 12: the same history exposure architecture C closed, arriving from the other direction. Law-tested.

**A DATE IS ARITHMETIC, NOT A WISH.** A date with a finish line produces a rate: "12 To go · About 0.8 a week", or "Due in 6 days" when it is close, or "Past its date" when it is gone. A cadence has no end date, it has a rhythm, so it is never paced.

**COPY IS PHRASED FOR THE CASING LAW, NOT AROUND IT.** "2 a week" becomes "2 A week" under the number-lead rule, and "6 days left" becomes "6 Days left", the capitalized UNIT the rule's own exemption list exists to avoid. Leading the segment with a word ("About 2 a week", "Due in 6 days") costs nothing and reads correctly.

**HEALTH IS DERIVED, NEVER TYPED.** `GoalData.state` has held whatever each goal was created with since Session 6; nothing has ever updated it. The goal header now derives **Done / On Track / Behind / Idle / No Measure** at render time and writes nothing back. Behind is claimable only against BOTH a date and a finish line, or a rhythm more than half through a window it is not half way into: without both there is no pace to be behind of and saying so is a guess. Idle needs POSITIVE evidence of neglect (seen completions, and the latest older than 14 days); silence on a device-local log says nothing, exactly as `isStalled` has always treated projects. Law-tested against a goal whose stored state lies.

**DROPPING A GOAL WRITES A DECISION (pick 17).** Deleting one threw away the only part worth keeping: six weeks later the question is never what the goal was called, it is why you stopped. Drop writes a Decision Record linked to the goal, and KEEPS the goal: it leaves Working Toward, stops nudging from Today, moves nothing, and its reason stays one tap away. The decision is written FIRST, then the goal is marked, because a goal marked dropped with no record of why is the exact state the feature exists to prevent. Law-tested on the ordering. The Why field is never required: a reason you cannot articulate at 11pm is still a reason, and a Save that refuses to save is how a record stops getting written at all.

**THE DESTRUCTIVE MOVE IS LAST.** Drop sits below the achieve offer, not above it. Encountering "Drop This Goal" before "Choose Its Areas" reads as the app's recommendation.

## BP5. The shape of a project (V4.20, Dave's picks 20, 21, 22, built 2026-08-24)

A project row said one of three words: Active, On hold, Done. None of them answered the two questions a reader actually has when deciding what to open.

**A HOLD HAS AN END (pick 20).** "On hold" with no date is a project that disappeared, and the list had no way to tell one from a project that was simply never started. `holdUntil` is the day it comes back; the row and the header carry the countdown, and a hold with no date says exactly that rather than pretending to be a plan. When the day passes the line turns warn ("Hold ended 9 days ago") and the page offers **Pick It Back Up**.

**ONE FILLED PRIMARY, EVEN WHEN A SECOND DECISION ARRIVES.** An expired hold puts a timely decision on a page that already had a red Mark Done. Two fills is the screen shouting twice, so coming back to a parked project takes the fill and finishing drops to the quiet tier for that one case. Nothing is hidden; one of them is simply not shouted. Law-tested.

**AN EMPTY PROJECT GETS A FIRST STEP (pick 21).** Four of his seven projects were unstarted, not unlinked, which is why the self-critique killed the suggest-links-by-category idea this replaced. A project with no tasks is not waiting to be connected to something, it is waiting to be BEGUN, and an empty add-field said nothing about how. Gated on the AI, like every other First Step, so the button never promises what it cannot do.

**HOW BIG IS THIS (pick 22).** Not a size someone types, which decays like every other self-report, and not a task count on its own, because four ten-minute tasks and four half-day tasks are not the same project. "4 Open · About 3h 20m", from the SAME learned per-category durations Plan My Day places blocks with, so a project's stated size and its calendar footprint can never tell two different stories. Law-tested on the shared source. The word "About" is load-bearing: these are learned averages, not commitments.

**A GOAL ROW SPEAKS ITS FINISH LINE.** The list and the detail page take the same derivation, so they cannot drift: "0 of 3 This week", "0 of 12 Done", "0 of 1 Projects done". Health earns a word only when it is worth saying, which is Behind or Idle; "On Track" on every row is wallpaper.

## BP6. The ties (V4.21, Dave's picks 23, 24, 25, 26, 27, 28, built 2026-08-24)

Six places where two features already held both halves of a link and nothing joined them.

**23 · GOALS CLAIM TIME ON THE CALENDAR.** Plan My Day has ranked goal-moving tasks above goalless ones since 2026-08-09, but it read the project chain only, so most of his real work ranked as if it moved nothing. Both surfaces that build plan candidates (Today and Schedule) now read the same upward index architecture C built, and the plan rows apply pick 31 through the same `movesLine` the Now card uses. Law-tested on both.

**24 · MONEY FLOWS INTO SAVINGS GOALS.** A savings goal has held real logged money since Money v1, and the only door to it was two taps deep inside the Bigger Picture. Money gets entered where money lives: a **Saving Toward** band on the Money tab, below Bills, with the same write and the same law (only real logged dollars, never a skipped purchase).

**25 · DECISIONS ATTACH TO THE GOAL.** They always could; goals have been in the attach picker all along, and the goal page was the one place that never showed the result. It carries the same banner the project page has had since Screen 04: you reopen the thing six weeks later and the reason is sitting there before you can second-guess it. A dropped goal leaves the attach picker, because it already has the decision that ended it.

**26 · EMAIL-BORN TASKS INHERIT.** A task made from an email notice landed with a due date and nothing else, which sends him back to the inbox the band exists to keep him out of. Inheritance is DERIVED, never guessed: no title matching and no category heuristic, only the fact that a task from this same thread already exists and somebody already filed it. The first task off a thread inherits nothing, which is correct; every one after it joins its sibling, newest filed sibling winning. The thread id is stored so the second task can be smarter than the first.

**27 · NOTES BELONG TO A PROJECT.** The reverse lookup has existed since Session 6 and nothing fed it except a user who remembered to open the link picker afterwards, so the section was empty on every project he had. A note written from inside a project is born connected, titled with the project's own name because a note you have to name before you can write it is a note that does not get written. The head renders whenever the project can make one, not only when one already exists: a section that appears after you have already solved the problem solves nothing.

**28 · THE BRAIN KNOWS THE CURRENT GOALS.** Every AI feature in the app read `Run three times a week (on_track)`, where `on_track` is the stored field nothing updates: the model has been reasoning about statuses typed once, months ago. It gets the DERIVED health and the finish line now, from the same functions the goal page renders, and dropped goals are left out entirely. Law-tested.

## L6. A glyph is not text, and now it has its own token (V4.22, Dave 2026-08-24: "make sure all red icons in light version are Jarvis red. It looks a little off on the icons there")

He was right, and the cause is the trap this catalog already names twice: **a token that serves two roles will eventually be changed for one of them.**

**THE BUG.** `--accent-chrome` served both the red TEXT that sits on the page (active tab label, section eyebrows, See All) and the red GLYPHS on nav lists. In dark that is harmless: the page is black and one value, `#FF2B3C`, clears both bars. In light they are different bars. Text on `#F3F4F9` needs 4.5:1, which caps red at `#DA0012`; a glyph carries no words and answers to 3:1, where the real brand red measures **3.32 on the worst light ground and 3.71 on a white card**. So light quietly dragged every brand glyph down to the text red, and the More list, the Brain list, the tip icons and the schedule rail all went crimson instead of JARVIS red. The block that made the sweep said in its own comment that chrome "is the brand red in both themes"; that stopped being true the day Daylight shipped and nothing caught it.

**THE FIX.** `--accent-glyph: #FF2B3C`, defined once and never overridden by a theme, because one value clears the glyph bar on black AND on paper. Every icon-only consumer takes it: `.lib-ico`, `.lib-ico-brand`, `.tip-ico`, the schedule holds rail, and the wordmark J (whose light one-off is now deleted, since the token carries it). Two icon-only controls that inherited the TEXT token instead, `.voice-now` and `.barbtn`, take it in light only, because in dark `--accent-tx` is WHITE and they read correctly that way.

**DARK CANNOT MOVE, BY CONSTRUCTION.** Dark's chrome was already `#FF2B3C`, so every repointed rule resolves to the identical value. Proven, not asserted: More, Today and Tasks are byte-identical with the old rules re-injected, and Schedule's only difference was traced to the repaint that injecting a stylesheet causes at all, which vanishes when the injection is held constant.

**WHAT DELIBERATELY DID NOT CHANGE.** The tab bar. `.tab.active` colours the icon AND its label from one value, the way Apple's own tab bars do. Splitting them would put `#FF2B3C` dots four pixels above a `#DA0012` word, which reads worse than either, and taking the label up to brand red would drop permanent navigation text to 3.38:1. Fills also keep `#E2051E`: no full-red-channel colour can carry white text at 4.5:1, so a red that carries white has to be darker, and that is a different job from a glyph.

## §AC. Email, the focus-and-honesty pass (V4.25, Dave's picks 2026-09-12, thirty items approved as recommended, built in Pushes A through I)

The harness (`JARVIS_EMAIL_PREVIEW_2026_09_12.html`) is the approved mock; where a sentence here and the harness disagree on a visual, the harness wins. Every rule below is held by a law in `src/laws/email.test.ts` or `src/laws/laws.test.ts`, each proven to bite before it shipped.

**EM1 · THE FIRST SCREEN ASKS ONE QUESTION (2026-09-12).** View chips, then the outcome segments (Needs You / Waiting On / Nothing Owed), then the Needs You list with **Sweep** as the section's head action, then a quiet **Tools** head at the bottom holding Clean Out, the timed drain, Read It to Me and Standing Rules. Search and the account chips draw on All Mail, where the harness puts them.

**EM2 · ONE ROW ANATOMY (2026-09-12).** Wherever a thread row renders: sender white and semibold on line one with the time quiet at the right, or a deadline chip in the time's place, never both; the gist or subject on line two, bold only when unread; the account as small-caps text after it, never a pill. Unread is weight, never a dot.

**EM3 · THE LEADING COLUMN IS ONE DECISION (2026-09-12).** A person gets a face, warm and stable per sender; a machine keeps the 3px rail, centred in the same 34px slot, lit only for a stated deadline. `rowAnatomy.ts` decides, once, and a test holds the both-signals rule.

**EM4 · ROW RHYTHM (2026-09-12).** 10px row padding, the headline clamps at two lines, the account rides line one, the subject may wrap to two.

**EM5 · FACTS IN MAIL (2026-09-12).** Non-interactive per-row data (what a thread waits for, the sender's own words, a rule's account and switch) renders as `.facts` through one component, `factsLine.tsx`, middle dots between fragments, at most one semantic colour per line (K.3). Filled chips and capsules are for things you tap.

**EM6 · A JSX TEXT NODE CANNOT CARRY A BACKSLASH ESCAPE (2026-09-12).** `\u00b7` between a `>` and a `<` renders as a literal; inside braces it is a string. Law 3 scans every component.

**EM7 · ONE SHAPE FOR EVERY OFFER (2026-09-12).** The batch unsubscribe and the auto-noise offer are a `NoticeCard` with one capsule and a quiet alt in the user's voice; a completed batch is a receipt line that names the senders and carries one Undo; Standing Rules is a Tools row, not a foot link.

**EM8 · EVERY COUNT HONOURS THE ACCOUNT CHIP AND THE DESK (2026-09-12).** The Sweep's number, the segments' numbers, Clean Out's piles, the weekly close and the close-out line all count `visibleRows`, and the Clean Out row names its scope ("All Accounts" or the account's label) so a disagreement is legible rather than silent. Search runs against the chosen account and its floor says which.

**EM9 · STANDING RULES STAY SENDER-ONLY, WITH AN ACCOUNT AND A SWITCH (2026-09-12).** A rule is `{bucket, account?, enabled}` and nothing more; Off keeps the mapping and stops the rule being consulted; the account chips are a full-width line under the row, and the facts line says "Account: All · On". The v1 store migrates on read under the same key.

**EM10 · THE WINDOWS EDITOR IS A LIST (2026-09-12).** Days read Su Mo Tu We Th Fr Sa and invert when on, never the red fill; each window is a "9 AM · 45m" row with a chevron into a single-window editor; a window that would run past midnight is refused with an inline line, never truncated; the sheet says "Times are device local"; the escape hatch on the curtain says **Open Anyway**, the words the sheet already promises; "Same on Every Device" is a per-device opt-in to the mail mirror.

**THE SWEEP CAN BE PUT DOWN, AND ZERO IS A QUESTION (2026-09-12).** Backing out parks the hand (`jarvis.mail.sweep.session.v1`) and the next visit within a session offers "Continue Where You Left Off" with the seat and the parked plan text; the clock at zero shows a "Time's up · 5 of 9" card over the current one (whose own actions are gone, so one filled red stays on screen) with Finish This One, 5 More Minutes, Stop; the finish screen ends with "N still need you". Read It to Me speaks one sentence per utterance so Pause and Next are real.

**THE COMPOSER KEEPS HIS WORDS ON THE DEVICE (2026-09-12).** Every change autosaves to `jarvis.mail.composeDraft.v1`; Cancel's Gmail draft is still the only Gmail Drafts write; For You leads with "Continue Your Reply" when a local reply has a thread and words; a From row of account chips sits above To when there is more than one inbox; the Drafts chip says "25+" once any account hits its cap.

**ONE TASK PER THREAD, ON EVERY MANUAL PATH (2026-09-12).** The Sweep's task card and Later, the ledger's Add Task, the attachment offer, the waiting row's Add Task and the Later picker each ask `dupTaskGuard.ts` first and offer Open Task instead of a second task. A Needs You row's swipe reveals Later, in the defer amber, which asks Tonight / Tomorrow / Pick a Day. A proposed day the sender named but the app could not resolve is a chip on the task, never a due date; the two never sit on one task.

**WHAT NEVER BECOMES AN EVENT (2026-09-12).** The parked Sweep and the compose autosave are UI state; no event writer reads either store and the store modules never emit.

## §AA. The Astra pass (V4.23, Dave's picks 2026-09-12, built in Pushes A through J)

The harness (`Claude outputs/JARVIS_ASTRA_PREVIEW_2026_09_12.html`) is the approved mock; where a sentence here and the harness disagree on a visual, the harness wins, and where the harness and a law below disagree, the law wins and the commit says so. Every rule is held by a test in `src/laws/astra.test.ts` or `src/laws/laws.test.ts`, each planted, watched fail, and reverted before it shipped.

**G2 · THE LIGHT PALETTE IS APPLE'S (2026-09-12).** Dark palette values stay; light repoints green, yellow, orange, blue, purple, teal to Apple's exact iOS light system colours, as shipped, including as text. The contrast assertions on light intent colours are replaced by a pin on those exact values.

**G3 · ONLY REAL CONTROLS LOOK LIKE BUTTONS (2026-09-12).** Facts render as inline text on one line separated by middle dots; filled chips are for choosers and filters only; every other action is a capsule.

**G4 · A FACT WEARS ITS INTENT (2026-09-12).** Grey subtext where it makes the most sense; a fact that carries meaning takes its intent colour instead. A category is a coloured 7px dot plus plain text, never coloured text.

**G5 · THE STATE WORDS ARE A CLOSED SET (2026-09-12).** FIXED, FOCUS, PROTECTED, FLEXIBLE, PROPOSED, LIVE, COMPLETED, KNOWN, LEARNED, WATCHING, NEEDS CONFIRMATION, FADING, RULE, as coloured small caps from CSS, never a filled pill; a new word is a ruling added to the list on purpose.

**G6 · DENSITY (2026-09-12).** One title line, one facts line, one capsule on every new surface. No sentence subs.

**G7 · RED STAYS WHERE IT IS (2026-09-12).** Nav glyphs, steel heads, the energy line, the tint. Cards stay scarce. The capture bar stays static. Purple is goals and JARVIS-made knowledge, sky is time, cyan stays health only.

**G8 · COUNTS, NOT PERCENT (2026-09-12).** Percent is allowed inside Insights reports only, and there only as "26% vs usual 35%" beside an area's hours. Two standing exceptions by Dave's ruling: the goal page's dollar ring and the gym's percent of a lift max. Decisions are never counted, on the Decisions list and on a contact's Decided with Them head alike.

**THE FACTS PRIMITIVE (2026-09-12).** `.facts` replaces the free-form sub on every new or rebuilt row: flex, wrap, 14px, `--tx-3`, children `.fact`, a middle dot drawn between neighbours; `.fact.warn`, `.fact.good`, `.fact.sky`, `.fact.purp`, `.fact.red` carry an intent colour and at most one of them sits on a line (K.3, held by law 4); `.fact.cat` is the dot plus text; `.fact.st` is the state word. Health surfaces keep their own rule (healthSkin). AMENDED 2026-09-26 (§AM): `.fact.sky` retired 2026-09-21 and `.fact.purp` on 2026-09-26, because purple is not in the Colour Key; an estimate is `.fact.est` (sky), a neutral date `.fact.date`, and `astra.test.ts` fails if either retired variant returns.

**THE REMEMBER STAR (2026-09-12).** `.row-star`, a 16px outline star at the leading edge of a row, filled yellow while a strand linked to the row's entity exists. On mail, task, event, people, decision and note rows and on an AI answer in Chat it is a tap that writes a told-rank fact and links it, with Undo; on a strand row it is a marker. It is not the row's control and does not count toward R.1 (law 3).

**THE HERO RING ALL DAY (2026-09-12).** `.dring`, a 64px conic ring (at text size 1.0; the ring and its 50px disc scale with the type since 2026-09-26, so the 11px caps word stays inside the disc at 1.4) in the good fill over the pressed ground, done over total inside, tabular, rendered all day and hidden only when the total is 0. On a dollar goal the same ring shows the dollar measure with the one percent the goal page is allowed. **Addendum (2026-10-13, issue 108 S1, Dave: "scale up the existing header elements in their current places and colors"):** the Today header's copy of this ring is 72px with a 58px disc and a 20px number, in the header only (`.today-hero .dring`); its extra width comes out of the gap beside it (12 to 4px), so the text column keeps its width. The copy inside How Today Went and the goal page's ring keep the 64. The header's greeting is 38px (was 34) and the chips' numbers are 26px (was 20), with the chips' side padding at 10px to keep four chips on one row at 390; the face, weights, tracking, colours and the 11px caps words are unchanged. `today/headlineScale.test.tsx` holds it.

**THE BRAIN'S TWO-BAND TOP (2026-09-12).** Shaping JARVIS Now (up to three strands in recall order) and Needs You (capped at two: a watching detector, a fading fact, a writing rule waiting for a word, a possible principle) as `sh2` heads, not quiet, above a quiet Explore head over the nav list; with both bands empty the hub is the nav list. No headline count, no Recent Learning, no Coverage grid.

**NEEDS YOU IS THE EMAIL BAND'S HEAD (2026-09-12).** On Today the Needs You head leads the mail band, and the same head on the Brain hub is the one place JARVIS asks; each row carries one capsule.

**MILESTONES ARE A MEASURE (2026-09-12).** `{ kind: "milestones", items }` beside count, cadence and projects; progress is done of total; the goal page shows the next milestone with its Done, the list with the task-check anatomy, and Add Milestone as a row-act.

**COMPLETED IS THE CLOCK'S WORD (2026-09-12).** On past schedule rows COMPLETED is derived from the clock every render and never stored; no schedule entity gains done, completed or outcome (law 8). This is the whole of the do-not-touch carve-out on item 2; items 1 (events are not first-class) and 3 (iOS modals) stand.

**CHECK-IN, DECISIONS, LEARNED RHYTHMS (2026-09-12).** A goal nothing can measure asks Ahead, On Track, Behind and writes an asked-rank strand, never GoalData.state. A decision remembers its source, its expected outcome, its outcome word and every home it is attached to; Make It a Rule writes one values strand linked to the decision. Your Routine's Learned Rhythms moves a block with one tap and an Undo.

**OPEN ITEMS (2026-09-12).** Thirteen strand categories with reworked caps before launch (six today, `StrandData.type` carries the kind). Link preview and note link blocks, revisited later; notes carry quote, divider and callout now.

## §AB. Health, the Apple Fitness pass (V4.24, Dave's picks 2026-09-12, built in Pushes A through G, 12 and 13 Sep 2026)

The harness (`Claude outputs/JARVIS_HEALTH_PREVIEW_2026_09_12.html`, master `JARVIS_HEALTH_BUILD_MASTER_2026_09_12.md`) is the approved mock for every Health and Gym screen. Dave's 2026-09-13 ruling on the Health home page (simplify: inviting log tiles, no pill-wrapped facts, the adds at the foot, no This Week head) overrides the harness there. Every rule below is held by `src/laws/healthSkin.test.ts`, `src/laws/healthPrivacy.test.ts` or `src/laws/healthIntegrity.test.ts`, each planted, watched fail, and reverted before it shipped.

**R1 · THE PRIMARY MOVE IN HEALTH IS JARVIS RED (2026-09-12).** `.health-ruled .btn-primary`, the hero's Start pill and the Log bar take the accent fill; lime is data only, and no primary anywhere resolves to a ramp hue (law 1).

**R2 · SUPPORTING TEXT IS `--tx-2` (2026-09-12).** Dates, units and readings are coloured facts; `--tx-4` survives only on Log it; no opacity on any health row or card that carries text, press states excepted (law 4).

**R3 · THE LIGHT RAMP IS THE DARK RAMP (2026-09-12).** The six `--hl-*` hues and their tints are byte-identical across themes; light no longer darkens them (law 3).

**R4 · HUE BY MEANING (2026-09-12).** `health/hue.ts` is the one table: lime for logged work, sets, PRs and done; cyan for the rest timer, the current set, readings, reference values and water; amber for time, duration, load, plates and a meal; violet for sleep and bedtime; blue (`hblue`) for medication; pink for discomfort. A tile takes the hue of what it measures, never its grid slot; a metric's hue is the person's own choice with cyan as the default.

**R5 · GLASS CARDS, NO GLOW (2026-09-12).** 18px radius as everywhere; the hero loses its lime rim and bloom, tiles their glow, `.se-pr` and `.se-dot` theirs.

**R6 · THE TILE ANATOMY (2026-09-12, simplified 2026-09-13).** `.h-tile`: the glyph in the tile's hue on its tint, the name at 13px, a filled + at the end, the value at 34px or Log it in the hue, and when it was logged. Never a sentence under a tile.

**R7 · THE HEALTH EXCEPTION TO K.3 (2026-09-12).** A health facts line may carry more than one coloured datum, because the ramp's job is to make data read at a glance; labels and connective words stay `--tx-2` and never wear a hue (law 2). Everywhere else one coloured fact per line still holds.

**R8 · THE SESSION OWNS THE BOTTOM EDGE (2026-09-12).** While a session is live the capture bar and the tab bar are hidden and one sticky `.logbar` with one red Log sits where the note editor's bar sits (law 5).

**R9 · THE SET ROW SAYS ITS STATE (2026-09-12).** `gym/stateWord.ts` is the closed set: Now · Set N in cyan with a 1.5px cyan inset rule on the open chip; Done with a lime check; Up next · Set N in `--tx-2` at full opacity; Warm-up at full opacity; Skipped. Never inverted steel, never red.

**R10 · UNDO ON EVERYTHING, NOTHING SCHEDULED (2026-09-12, 2026-09-13).** Every log toasts a receipt with Undo, and a logged entry is taken back by the moment it was logged, queued or landed alike. Nothing in Health is scheduled, scored, or compared to a target; the one guard on medication asks before logging the same med twice inside ten minutes and never says a dose is due.

**THE MEDICATION MODEL (2026-09-13, Dave: "I just want people to be able to log and track things").** A medication is a name and an amount the person typed, with no schedule, no times per day and no next dose (law 6); a dose records the med and the amount as typed; the Medication page is one row per med with the amount in blue, Last {time}, and one red Took It; the timeline names the med and carries Undo on today's rows.

**THE REGION LIST (2026-09-13).** Discomfort offers Map or List; the list is twelve generic regions (`health/regions.ts`), each written with its own coordinate on the same map so a named region and a tapped one cluster together; a place, never a name for what is wrong with it.

**A MEAL IS TEXT (2026-09-13).** `health_meal` is category, the moment, the words, and the queue's clientId; no amount, calorie, macro or grade can be added without law 7 failing.

**THE WEEKLY SETS BAND IS A SETTING (2026-09-13, Dave: "I don't want anything hard wired that shouldn't be").** The studied range keeps its citation as the default; a band set in Health Settings replaces it, is labelled yours, and the lift page and the Health page compare against the same one.

**THE EXPORT CHOOSERS (2026-09-13).** Take This to the Doctor is a window (6 Weeks, 3 Months, or two dates) and a set of kinds (Doses, Bedtime, Ate Before, Effort, Meals once one exists); plain text through the share sheet or Copy, never sent by itself, and still the family's own log, never a medical record.

**ONE ROW PER QUEUED WRITE (2026-09-13).** Every health log and finished workout is stamped with a clientId when queued; a replay after a lost answer lands as the same row (law 9, migration 0039).

**PART 3, THE HEALTH AND WORKOUTS BRIEF (Dave's 25 answers of 2026-09-13, built in five waves the same day).** Favorites lead every picker as a pill, never a hued word; a merge is reviewed (what it reaches) before it runs and its receipt carries Undo. A group can rest after the round instead of after every set, and never offers a phantom turn; a set can drop, and a drop counts in tonnage and nowhere else, reading as Drop in the load hue. Every insight card opens on its evidence (kind, range, records, method, shows, does not show, the minimum and why) behind one quiet Evidence pill; every minimum is a named constant with its reason; short of one the section says "not enough days yet"; Explain hands the model the rows and nothing else. The Brain counts typed kinds (medication_logged, meal_logged, bedtime_logged, workout_started, set_logged); a day finished twice from two devices is asked about, never overwritten; Health's More folded into the Settings door. Equipment is one chooser with all eight conventions, a label and never a conversion, kept with every logged set; a session keeps the plan it started with; a swap after a set keeps the original's records; Also Update the Program is the one explicit write from a session edit; finishing marks the day's gym event; the Assisted engine is double progression from completed working sets with the marks winning, Manual and Program beside it, and every suggestion shows its basis on tap.

## §AD. Health to the ChatGPT reference (Dave 2026-09-14: layouts, buttons, functions, logic and details from the reference; the styling untouched)

The reference (`Claude outputs/Jarvis_Health_Complete.html`, the codex iframe) governs what the Health pages DO and how they are laid out; every hue, size, tile and chip is the one §AB already draws. Built in six waves on main, 14 Sep 2026.

**THE OVERVIEW HAS THREE TABS (2026-09-14).** Overview, Training, Logs as one `.segmented`. Overview leads with YOUR NEXT WORKOUT (`.h-hero-head`, the program named beside it), the day, its facts, one filled Start Workout and Have Less Time? (20 min, 30 min, Full Workout); a shorter pick opens the fit sheet already priced to that budget. Then Quick Log, Training at a Glance (stat tiles, `.h-tile-stat`, no +), This Week as seven dated circles (`.h-week-dates`) and the review row. Training lists the program with Up Next and Last Workout; Logs is the timeline, the sync receipt and the doors (Medication, Other Metrics, Rate a Session, Review and Export, Settings).

**THE REFERENCE'S FOUR SHORTCUTS (2026-09-14).** Bedtime, Meal, Water and Check In are on by default; Medication is the optional tile with its last dose. An older settings record is seeded with the four once (`seeded: 2`), then the choice is his. Water with no metric yet seeds it on the first tap.

**CHECK IN IS WORDS (2026-09-14).** `health_checkin` (migration 0040) is energy (Low, Okay, High), mood (Low, Neutral, Good) and a note, at a moment. Never a number, so it feeds no correlation surface; D11 on mood stands by shape.

**THE SHEET IS A PORTAL (2026-09-14).** Every rule a set row needs (`.se-chip`, `.se-kick`, `.se-plates`) also names `.sheet-scrim > .card`, because Edit Exercise renders outside `.health-ruled`. A set is two lines: Last rides the kicker line at its right end. Rest is a menu of presets. Sets, reps, weight and unit are always-out rows; the strip sits behind Customize Individual Sets. Save wears the sheet ink on every portal sheet.

**THE FOCUSED WORKOUT (2026-09-14).** A planned set is an editable row (`.se-grid`: weight, reps, a lime tick) that logs what the fields say; the header carries the sets meter (`.se-meter`); Up Next, Adjust Time (10, 20, 30 minutes left, No Cap) and Plate Calculator (`gym/PlateSheet.tsx`) are rows under the strip.

**THE DAILY PAGES (2026-09-14).** Sleep is the bedtime mark plus last night's hours to the Sleep metric; Meal offers recent meals as chips and a When clock; Took It a Time Taken; Discomfort three optional words and a note after the tap; Refill Runway a balance correction; the export offers Check Ins; Customize carries one Workout Reminder.

**THE LIFT PAGE LEADS WITH THE BEST SET (2026-09-14).** Best Recorded Set with its date and the session count, the Epley estimate behind a row and labelled as an estimate, Milestones before Sessions.

**BOOKING, YOUR TIMES (Track 3, 2026-09-14).** Settings > Booking is the preview's one screen: available, the days, the slot length, who can book, the visibility, kept on the device until the Track 3 project exists (`docs/TRACK3.md`).

## §AE. The approved Health design (Dave 2026-09-14: "Your week, in view." and "See what's changing.")

The image is the visual direction; the dress stays the app's (black, charcoal cards, white ink, the ramp by meaning). Every number on these surfaces comes through `insights/analytics.ts`, and `docs/ANALYTICS.md` is its prose.

**THREE HEALTH VIEWS, ONE NAV (2026-09-14).** Health, Insights and All Data as one `.segmented` at the top of each (`insights/HealthNav.tsx`); the concept's bottom bar is local navigation here, the app's tab bar keeps its job.

**THE WEEK CARD (2026-09-14).** `.h-week-card`: the eyebrow and the range, the count at 44px in lime beside seven bars on real dates (`.h-bar`, lime when trained, the label full ink on today), three readings in their hues (`.h-stat`: lime for sets, amber for time, violet for sleep with the nights counted). Every one is a button to its records; a bar opens that day.

**RESUME, AND NO START BESIDE IT (2026-09-14).** While a session is open the next-workout card says Session Open and offers Resume Workout alone; the one-filled-red law's EXCLUSIVE map records the ternary.

**A FINDING IS A ROW (2026-09-14).** `.h-find`: the glyph on its tint, the title, the reading in its hue, the context in full ink, the action word in cyan, a chevron. Three at most, in the order change, observation, issue. Nothing is claimed as a cause.

**INSIGHTS' CARDS (2026-09-14).** `.ins-big` for the headline number in its hue; `.ins-chart` with dated points that open their session and a `<details>` list twin; `.ins-bar` rows with lime for a muscle and amber for Unassigned, the coverage stated; `.ins-nights` as violet blocks for logged nights and short ticks for the gaps. A card that spans more than the period says so on its face.

**ALL DATA ROWS (2026-09-14).** The record's hue as a dot (`.ad-dot`), the title, the time and the value in the hue, the detail and a source that is not by hand, in full ink; Delete as a quiet capsule only where the row has no editor of its own.

**THE DURATION CARD (2026-09-14).** Active in lime, or amber with a Review count when flagged; elapsed, parked and the sets' span as facts; End at the Last Set and Set the End Time as create rows; every correction listed as a fact.

## §AF. The writing system (Dave 2026-09-14: the shared writing and editing brief, Appendix A rulings)

The brief cites `JARVIS_UI_CONTRACT.md` as the locked styling source. No file of that name exists in this repo; this catalog is the styling source that does, so the four rulings the brief's Appendix A records are amended here, in the same push as the editor.

**ONE DOCUMENT SURFACE (2026-09-14, conflict 4).** The Add Block sheet and the block-per-field editor are superseded. A note is one continuous document (`shared/DocEditor.tsx`, Tiptap on ProseMirror), and the block library's capabilities live on the Insert menu of the writing bar. The rest of the Notes ruling stands: title, category kicker, date on the right, grouped by recency, the group-by dropdown.

**THE EDITOR ROLES (2026-09-14, conflict 3).** Two named roles join the type scale, shared by any document surface and never a Notes-local exception: editor body, 18 over 1.5, weight 400, primary ink (`.doc-pm`); editor title, 30 over 1.15, bold, minus 0.02em (`.doc-write .doc-title`). Headings inside a document step 24, 21, 18. List items sit 6px apart. A checklist line is 44px tall with a 44px checkbox target.

**THE READING GUTTER (2026-09-14, conflict 2).** The document level of the editor wears a 20pt side gutter (`.doc-write`), an editor-surface exception to the 16pt screen edge, for line length and reading comfort on long pages. Every other surface keeps 16pt; the compact and quick levels inherit their host's edge.

**THE WRITING BAR (2026-09-14).** While the document has the keyboard, one bar sits on top of it (`.doc-kbar`, pinned through the visual viewport tokens `--vv-top` and `--vv-h`): Undo, Redo, Format, List, Insert and Done, capsules throughout. A menu row opens above it (`.doc-kmenu`) with chips. Every control swallows mousedown. The tab bar and the composer step aside (`body.writing`). Done blurs; nothing on the bar saves, because saving is not a control.

**THE SAVE LINE (2026-09-14).** One quiet line under the document (`.doc-save`): Saving, Saved on device, Synced, or Couldn't save with a Retry capsule in red text. Never a spinner, never a word said before the write returned.

**THE EXPORT SHEET (2026-09-14, wave 2).** The app's sheet chrome (grab handle, 22pt corners, content-driven height, the 40 percent scrim). A filename field with the resulting name under it; the four formats as rows (`.exp-format`: the glyph, the name in semibold, the one-line purpose in secondary ink, a ring that fills in the tint when chosen); one filled Export File as the screen's one red; Cancel quiet; Preview and More Options behind disclosures with a chevron that turns. The paste hint over the writing bar (`.doc-paste`) is a row of chips with one secondary word, Pasted, in front.

**FOLDING, FINDING, THE OUTLINE (2026-09-14, wave 3a).** A chevron in the structure ink before every heading (`.doc-fold`), turned when closed, and a closed heading wears an ellipsis; folded blocks are hidden, never removed. A match is on the amber tint (`.doc-match`), the current one on amber with black ink. The find bar (`.doc-find`) is sticky under the title: two rows of a field, a tabular count and quiet capsules. The outline is a sheet of rows indented by level. The note row's third reveal, Add, is in the tint.

**THE EDITOR ON THE OTHER SURFACES (2026-09-14, wave 3c).** The compose body wears the mail field's box (`.msg-compose-body`); a task's or a decision's notes sit in their group with the compact level; the workout note is the quick level on the sheet's surface; a Brain document is the document level on the page. The same bar, the same rules, the same tokens everywhere.

**JARVIS ON A SELECTION (2026-09-14, wave 4).** The word JARVIS on the writing bar in the reading hue (`.doc-kai`), only while words are selected. The preview sheet is two labelled panes (`.ai-original`, `.ai-result`) on the sheet's surface; Apply is the one filled action, Copy Result and Keep Original quiet capsules; the three filled actions (Apply, Insert After the Caret, Retry) are one slot on three exclusive branches and the one-filled-red law records it.

**THE INK RULING (2026-09-14, conflict 1), applied.** Four ink levels collapse to two app-wide: `--tx-2` and `--tx-3` are one secondary value (dark #D2D2D6, light #3A3A40), `--tx-4` is structure only (dark #7C7C82, light #8E8E93) and may never colour text. Applied by redefining the tokens in `jarvis-design-system.css` (the names stay, so no ported surface changed its markup) and sweeping the 74 rules that still painted words in `--tx-4` to `--tx-2`: placeholders, done and let-go names, the calendar's out-of-month days, block menus, meta lines, disabled labels. The two glyph separators drawn as `::before` content (`.r-cue::before`, `.fact + .fact::before`) keep the structure grey, as do every border, ring, chevron and leader. The law in `laws.test.ts` ("the structure ink never colours text") fails any rule that sets color to `--tx-4` again and holds the tokens to two tiers; the two browser-walk laws that pinned the old 30 percent quaternary were superseded and now hold the two-tier shape. The prefers-contrast boost keeps the shape with a stronger secondary. The two signals the ruling asked to re-check: a read email is dimmer than an unread one by weight (`.mfrom.strong`), not by ink, and a nested step count on a task row (`.tr-steps`) sits on secondary under a primary parent; both gaps are between primary and secondary and survive. Both halves are authored and measured (browserWalk.test.ts, "the secondary clears 4.5:1 and the structure grey 3:1 on every ground"): the secondary clears AA on the page and every surface in both themes; the structure grey was raised from the ruling's #7C7C82 to #84848A in dark and from the harness's HIG twin #8E8E93 to #8A8A90 in light so it clears the 3:1 non-text bar on surface-3 as well, where the first values measured 2.74:1 and 2.92:1.

## §AG. Reminders (Dave's build handoff, his interactive preview and his three answers, 2026-09-15; pushes A to E)

The preview at jarvis-reminders-dave-preview governs layout and behaviour; every surface below wears the app's own tokens, rows and controls. Dave's answers: facts as inline coloured words, never bordered chips; the page pushed from Today and a Life segment; the context prompt as a sheet.

**THE PAGE (`.rem-page`).** The large-title chrome with the date as an eyebrow over a plain "Reminders" (no tinted full stop since 2026-09-26: §AM keeps brand red for what can be tapped, and a title cannot) and the gear as the bar action; on Life, the Life title with the segments. The On Your Radar card (`.rem-overview`): the eyebrow, the count in the warm ink at 40px beside "for today", one secondary line, and the orbit (`.rem-orbit`: a 92px circle ringed in the warm ink, the arrow and "Take the Next Step"; All Clear with the good ink when nothing is due). The toolbar: New Reminder as `.btn-primary` (the page's one filled red) beside Search as `.btn-secondary`. The four views as the app's `.segmented` control. A search field in the sub-bar when Search is on.

**THE CARD (`.rem-card`).** A card that is a door: the area's tile (`cat-bg-`), the words at row-primary size and semibold, the facts line (the when in `.fact.red` once past, `.fact.warn` amber today or tomorrow and `.fact.date` small caps beyond, from the shared dayTone window since 2026-09-26, the area as `.fact.cat` with its dot, the rhythm plain), the options glyph in the structure ink, and one row of answers as quiet pills (the linked verb, Snooze) with the ring at the right. The first Ready Now card wears a warm left rail. Done strikes the words through; done, paused and skipped cards carry one pill (Reopen Occurrence, Resume Reminder, Restore Occurrence).

**THE DETAILS SHEET (`.rem-detail`).** The form sheet's chrome with Close; the words at 26px bold with the area and state as a facts line; When, Repeat, Follow-up and Opens as rows; Advice as a group when there is evidence; the one filled action (`.btn-primary`: the linked verb, or Mark Done), then a two-column grid of `.btn-secondary` (Snooze, Edit, Pause, Skip Today); History; More Actions as a disclosure with Export to Calendar, Edit, Pause or Resume, and the destructive row.

**CHOOSE A BETTER TIME.** A form sheet: the reminder's words as the group label, one note ("Only this occurrence changes · The schedule stays the same"), four chips, a day and a time row, Use This Time on the bar.

**THE FORM.** What Would You Like to Remember? as the field; When Should It Appear? as a menu row; for a timed one the Day and Time rows, In 1 Hour and Tomorrow Morning as chips, Repeat; for a prompt the cooldown; then the green line (`.rem-summary`: the good tint, the head in the good ink, one secondary line); then Area, Linked Action and Follow-up behind a disclosure. Read-from-your-words chips under the field.

**REMINDER SETTINGS.** A form sheet: Quiet Hours as a switch with From and To rows when on; Default Follow-up and Hide Sensitive Details as switches; the morning as a menu row; Alerts on This Phone with Send a Test Reminder as a chevron row on the phone and one honest note.

**THE CONTEXT PROMPT (`.rem-prompt-sheet`).** A sheet: an eyebrow in the tint saying what just happened, the words, one line, the linked verb as the one filled action, Continue Anyway, then Snooze Prompt and Turn Off in the grid, and Why This Appeared under a disclosure. Tapping the scrim continues.

**THE INVARIANT.** No surface renders a clock beside an unscheduled reminder; the word Unscheduled stands where the time would be.

## §AH. Start opens something (V4.26, Dave 2026-09-16: "a large Start button implies useful assistance, yet it merely starts a clock. The existing First Step logic is more valuable")

He was right twice. Start booked a fifteen-minute calendar block and called that help, and First Step, which works out the smallest real opening move, was reachable from one row in the app: the task that had already been overdue five days. The good logic was only available once you were already failing.

**ONE RESOLVER BEHIND EVERY START (2026-09-16).** `tasks/startAction.ts` answers one question about a task, a project or a goal: what is already openable here? It returns a structured action, never a sentence of encouragement, and the surface that renders it is free to be a row, a card or a screen. Start, Pick One, Just Fifteen and First Step stop being four different answers to the same question.

**THE ORDER IS HIS WORK FIRST (2026-09-16).** A blocker he named, then work he already saved, then a child he wrote in his order, then a linked record, then grounded assistance, then a task-type template, then one concrete question. A project starts through a real child task, never through a plan the app invented on the spot.

**THE CLOCK IS NOT WHAT START MEANS (2026-09-16).** The fifteen-minute block still exists, one tap further in, as a row under **Optional Support** that says what it will do before it does it. Nothing on the start path writes to the schedule, changes a date, or begins a countdown. The card that picks a task carries the promise in words: `No clock starts · No dates change`.

**A PLACE TO BEGIN (2026-09-16).** The top card replaces the unexplained Pick One. It names the task, says what is ready on it in the resolver's own words, carries one primary that reads **Start Now** or **Resume**, and answers **Why This** out of metadata a person can go and check: a real date distance, work he had saved, what the app actually found. It never claims urgency, available time, mood, difficulty, or a preference it decided he holds.

**THE WORKING SURFACE (2026-09-16).** Ruled screen, the task's name left, one card. Inside it: the action's headline, the facts line naming what was read and what is missing, a work area, and one filled red whose label is the exact verb (`Save Draft`, `Open Note`, `Mark It Done`, `Save Starting Brief`). Under the button, the line that says what it will not do. The two ways out, **Make this smaller** and **Something's in the way**, sit quiet and side by side, in the user's own voice, as the app's third and fourth named exceptions to Title Case.

**A CLASSIFIER MAY CHOOSE A QUESTION, NEVER AN INSTRUCTION (2026-09-16, the Mark It Done audit).** Dave photographed "Set up wallet card" answered with "Put what you need for set up wallet card within reach" and asked how that was a first step. It was not one: it was the task's own title pasted into a sentence frame, which is a mad-lib, and the primary then asked him to certify it, which wrote the invented sentence onto the task as a completed step. Reading a verb off a title is a guess, and a guess may now only pick which question gets asked. Wrong guess, wrong question, answered in his own words anyway; wrong invented instruction, and the app has asserted nonsense and asked to be believed.

**THE APP ASKS, AND KEEPS THE ANSWER (2026-09-16).** When nothing is linked, the honest floor is one question whose answer becomes the task's first step, undone, in his words. Next time Start opens, that step is the opening move and **Mark It Done** against it is finally honest, because he wrote it. Mark It Done is never offered against a step the app authored, and the writer can only tick a step it found, never push one.

**A HOLE IS NAMED, NEVER FILLED (2026-09-16).** A prepared message states the linked event's real day and time and leaves `Location still needed` as a warn fact. The alternative, writing "at the usual place", is how an app sends eleven people to the wrong field. A send to a group with no contact on the task says `Recipients still needed` rather than guessing a roster.

**OPENING IS NOT FINISHING (2026-09-16).** Every action's completion type says `completesTask: false`, and the type cannot express true. The save vocabulary is split finely enough that the line under the button cannot lie: `step_new` becomes the first step, `step_tick` ticks the step already there, `draft` and `note` append to the task's notes and **never replace them**, because a person saving a draft onto a task that already has notes must not lose the notes. **Finish This Task** is its own row and says that it ticks the task itself.

**BLOCKED MEANS SOMEBODY SAID SO (2026-09-16).** `TaskData.blockedBy` is written only by Something's in the Way, in the user's own words, and by nothing else in the app. A blocked task's row reads **Unblock**, it resolves to its blocker, and the top card will not offer it as a place to begin. A draft prepared against a blocker is a nudge and does not clear it.

**AN AUTOMATED SENDER IS NOT A CORRESPONDENT (2026-09-16).** A task born from a no-reply address never becomes "get back to them". It asks which error to look at, using the inbox's own `isMachineAddress` rather than a second list that could drift from it.

**LATER, AND ONLY LATER: THE BOX BECOMES A CHAT (Dave 2026-09-16, "Once everything else is complete I want that box to be an AI chat box").** Recorded, not built, and gated on his own condition. The rule above travels with it: a chat may ask, and may draft off records it really read; it may not assert a first step it invented. Step one stays his words or something he accepted. The deterministic question is the fallback whenever AI is off or unavailable. See `docs/HANDOFF.md`, Open items.

**ONE WORKSPACE PER THING, FOREVER (2026-09-16).** `jarvis.start.session.v1` is keyed by the entity, not the tap, so opening the same task ten times leaves one draft. A workspace opened and left empty takes no seat at all, so nothing offers to resume nothing. Leaving suggests a stopping point from the real last line written, and never demands one before letting him go.

## §AI. Mail takes action, and stops re-reading itself (V4.27, Dave 2026-09-16, on two screenshots of an interview thread)

Four complaints in one message, about the same screen: the **Where This Stands** card "look[s] awful"; a confirmed interview time "should be EXTREMELY easy to add to the Jarvis calendar · It should take ACTION if I want it to"; the email curtain "shouldn't close every single time I switch screens"; and the tab "shouldn't need to read my emails every time I go back to the screen it's killing api usage".

**THE CARD IS ORDERED BY WHAT THE READER CAME FOR (2026-09-16).** It had four text shapes stacked with no order to them. It is now: **what is true** (the state, the deadline and the next move as one `facts` line, which is the app's own shape for per-row data that is read rather than tapped), **what to do** (the calendar offer, then the decision offer, each a `row` with a capsule), **what was said** (Agreed and Still Open, behind one **More** row that owns its own line), and last **how to correct it**. The two correction chips used to sit directly under the eyebrow, where they read as the card's headline rather than as a correction to it; corrections are the rarest thing anyone does here and they now go last.

**A WIDE VERB TAKES ITS OWN LINE (2026-09-16).** **Add to Calendar** is spelled out, which is wider than a card this narrow can carry beside a meeting's name. The capsule wraps to its own line, right aligned, rather than clipping the title or wrapping the time. A row never abbreviates its verb to fit.

**READING HIS MAIL EARNS THE OFFER, NOT THE WRITE (2026-09-16).** A thread that settles on a time surfaces that time as a row with one capsule. The event is created **only on the tap**, with an **Undo** carrying the event's real id, and the receipt states the day and time in the app's own clock words rather than the model's phrasing. His exact ruling: he cares more about it *not* saving automatically than about the convenience. The law is scanned: no effect and no timer may reach the writer, and the card has no lifecycle of its own.

**THE SAME MEETING IS NOT FILED TWICE (2026-09-16).** Opening a thread reads the meeting's own day only, looks for an event whose source is this thread, and if it finds one the row says **On your calendar** and opens it instead of offering again. The check is a read; it can never create.

**A GOOGLE CALENDAR MIRROR IS NOT BUILT (2026-09-16).** He asked for the event to reach Gmail's calendar too, "if I want it to". This build's Google scopes are `calendar.readonly`, `gmail.modify` and `gmail.send`: there is no write path, no `insertEvent`, and `connections/google/config.test.ts` refuses an endpoint without a granted scope. Adding it means a new scope and a fresh consent from him. Recorded in `docs/HANDOFF.md`, Open items, not silently skipped.

**A PEEK OUTLIVES THE TAB SWITCH (2026-09-16).** AppShell mounts a tab as `{active === "messages" && <MessagesFlow/>}`, so every switch is a full unmount, and a peek held in component state died with it. **Open Anyway** now lasts until the curtain would lift on its own, which is what a person means by "I am working outside my windows right now". It is a window, not a switch: the habit still re-forms at the next opening, and turning the windows off clears the peek rather than leaving a stale end behind.

**THE READ HE ALREADY PAID FOR (2026-09-16).** The mount had no freshness gate at all, so a tab switch re-read the mailbox: about 93 Gmail requests per visit, per account (31 inbox, 26 drafts, 17 waiting, 17 sent sweep, 2 meetings). `messages/mailCache.ts` keeps the rows and one timestamp per pass. **Cached mail is still his mail**: a stale read paints immediately and the screen never blanks to spare a request. **A deliberate refresh always wins**: pull, **Load More**, **Try Again** and any write that changed the inbox force the read. Each satellite keeps its own clock in proportion to what it costs and how slowly its answer moves, and the sent sweep's four hours match `MailSnapshotPump`'s own.

**CACHED IS NOT SORTED (2026-09-16).** Rows that came back without a request say nothing about whether they have been triaged. The cache path hands that question to `runTriage` and never answers it itself; asserting it put unsorted mail under **For You** the first time anything re-ran the load.

## §AJ. Catalog V5, the uniformity pass (Dave 2026-09-18: "every single thing that visuals cover needs to be readdressed"; picks T1, R1, S1, C1, C4, F1, F3, P1)

The audit that produced this section, measured on the live sheets: 3,434 rules, 45 distinct font sizes in components.css alone against a scale of 8, about 110 uses of off-scale sizes, 29 distinct corner radii against a map of 7, 173 hex colours written outside the token file, two hairline weights for one divider, seven control heights. The catalog artifact rendered every primitive from the live values, and these are the rulings.

**THE TYPE SCALE, WITH ITS SMALL END NAMED (T0, T1).** Two stops join the ramp: `--t-caption` (13) for facts lines, captions, notes under a field, error lines and section-head words, and `--t-micro` (11) for state words, counts and micro labels. `--t-title` (26) is a sheet's own title, between the card title and the screen title. `--t-meta` drops from 15 to 14 so a row's second line separates from its first (T1). 157 literal sizes across the five sheets now read a stop; `--t-eyebrow` keeps its name at the same size as micro because it is a ROLE (uppercase, letterspaced), not a size.

**THE RADIUS MAP IS THE ONLY MAP (R0).** 84 literal radii snapped to xs 4, sm 8, md 14, lg 18, xl 22, pill and circle. The 3, 5, 6, 7, 9 and 12 that components had each picked for themselves are gone.

**ONE HAIRLINE (R1).** Every divider and card edge is 0.5px, which is what a separator is on a Retina screen. The thirteen rules drawing 1px joined them.

**THE TAP LADDER (H0).** Chips 28, capsules 34, fields and rows and bar actions 44, buttons 50. The segmented control's segment joins the capsule at 34 and its inner corner joins the map at sm 8 (X0).

**ONE CAPSULE, TWO INKS (C1).** 34 tall, `--t-meta`, semibold, on press-3. Red (`--tint`) when it acts on something: Snooze, Adjust, Resume, Write Back. The app's own primary ink when it only goes somewhere: See All, Open Inbox, Schedule, Add. A verb and a door no longer look the same, and neither is a different size from the other.

**CHIPS (C4).** 28 tall, `--t-meta`, filled with the selection colour when chosen. Down from 15px so four views fit a phone row.

**ONE FOCUS RING, ONE CARET, ONE PLACEHOLDER (F1, I0).** Every field shape wears the same 2px accent ring: the boxed input already did, the search bar does now through `:focus-within` on a transparent border it always carries, so nothing moves when it focuses. The caret is `--accent` in every editor, field and cell. The placeholder is `--tx-2` everywhere, per the ink ruling.

**AN ERROR IS NOT AN INVITATION (F3).** The error ring and the line under it are `--sys-red`, the destructive token both themes carry. The accent means tap this; it cannot also mean something is wrong.

**SECTION HEADS (G0, amended 2026-09-22 by §AM F7).** The head word is `--t-caption` at **700 with 0.1em tracking**, the count `--t-micro`. Only Now wears the accent. (It read 800/0.14em until the Subtext Catalog: `.ruled .sh2 .t` had overridden that to 700/0.1em on every ruled screen, which is most of the app, so the catalog was describing the rule that lost. There is one rule now, in `components.css`, and the override is gone.)

**CARDS (S1).** The glass treatment stays in dark (top sheen, translucent ground, two inset rims, the deep shadow) and flat white with elevation stays in light. Cards still drawing their own hairline and flat fill join it.

**RHYTHM (S0, the spacing sweep, push 3).** 487 padding, margin and gap literals lived in the sheets: 340 of them were a scale stop written the long way, and 147 were off the grid entirely (3, 5, 7, 9, 11). 331 now read their token and 105 snapped to the nearest stop, leaving 48. What is left is what should be: the negative margins that pay back a transparent tap border, 1px where a hairline is meant, four measured one-offs (a rail, a ring, the tap minimum), the chip padding the one-line clamp does arithmetic on, and the header gap measured from the Unified Headers mockups, which is 13 and not rhythm.

Four laws measure spacing arithmetically and were reading literals. They read tokens now, the same way the type laws read --t-name and --t-sub. One of them earned its keep in the process: the ruled row clamp was still computing with the 10px the state chip used to be, after push 1 moved that chip to --t-micro at 11, so the clamp was a pixel short of the thing it exists to fit. The same law also showed the box arithmetic double-counting a padding the stylesheet adds once, which the old hand-fitted number had hidden. Both are fixed.

**THE PASS IS ENFORCED, NOT JUST DONE (2026-09-19).** Two laws join the font-size law that has held the type ramp since August. One fails any bare-pixel border-radius: a corner is a stop on the map, a flat 0, a percentage (a shape rather than a corner) or the 1px rounding on a hairline-scale mark. The other fails any padding, margin or gap literal that is not explained: a negative, which is always compensation paid back against a transparent tap border; a 1px hairline; or one of seven measured values named in the law beside its reason. Both passed on their first run, which is how the sweep proved itself complete rather than mostly complete.

A structural audit of the corners looked for lists with no head, screens with no empty state, and pages carrying more than one filled red. Every hit was a false positive. The filled reds are the files already in the one-filled-red law's exclusive map. The headless lists are card decks and sheets, where a head would be wrong. The one real-looking gap, the Gym library's list, already states its name and its count in the bar, which its own test caught the moment a second one was added. The corners were never neglected in structure; they were neglected in chrome, and push 2 fixed that.

**ORDER (P1).** This push lands the tokens across every stylesheet at once, so every page moves together. The corners follow one push each, in the order the catalog names: Settings and its subpages, Onboarding, Search and Quick Capture, Brain, Money, Insights and Review, Messages internals, Gym. The front pages take the token sweep only; their layouts were settled the week before.

Three laws were repinned to the tokens rather than to the literals they used to name: the shelf head reads `--t-h2`, the ruled row's provenance reads `--t-caption`, and the one-line clamp derives the chip's height from `--t-micro`. That is the point of the pass: a law that names a number has to be edited every time the number moves, and a law that names a token never does.

## §AK. One Grey, Ever (V5.2, Dave 2026-09-22: "TOO MUCH GREY SUBTEXT... styled different if it shares a line w grey subtext")

The original ruling (V5.1, 2026-09-21, five screenshots), in his words: "it should say one thing up top or just say whatever it says up top. And if there's subtext, you can make it gray with regular font one time. And then after that shit has to look different. If you want to bold something in gray, fine. Color coordinating, dots, chips, whatever. But I never want to speak about this again."

**V5.2 PULLS THE WEIGHT EXEMPTION.** A protected-time block row (`LockedRow.tsx`) said "Focus time" in grey, regular weight, and shared its line with "Until 7:00 PM" in the same grey, bolded -- exactly what V5.1 called out as fine. At Dynamic Type 1.4x, on a block holding four tasks, the two were still one grey mass fighting for the same width: "Until 7:00 PM" lost and wrapped alone, stranding a bare separator dot at the end of the line above it. Dave: "It's all of the verbiage as well. It looks awful and it's wrapping. TOO MUCH GREY SUBTEXT. I want a rule that only allows one grey subtext item per line. Everything else has to be styled different if it shares a line w grey subtext." Bold-on-the-same-grey is not a different style, it is a heavier shade of the one grey it was supposed to stand apart from. It is no longer sufficient on its own. (Fixed there by moving the until-control to `--tint`, the app's own colour for tappable-but-not-a-button.)

**THE LAW.** On any row, under its title, at most ONE run of text is secondary ink at regular weight. Every other thing on the row is told apart by something you can see without reading it:

- **colour** -- a fact wearing its intent (§AJ G4: a date in cyan, a count in the category's colour, a state word in its tone; `--tint` for a control that is tappable but not a button);
- **a mark** -- the category dot, the event mark, the project pie, the goal ring, ahead of plain words;
- **a fill** -- a chip or a pill, which carries its own ground;
- **caps** -- a state word or an eyebrow, which is told apart by its letterforms.

Weight may reinforce one of these; it may not be the whole of the distinction. A run that is only the row's one grey, made heavier, is still the row's one grey -- if the row already spent its one grey elsewhere, this run needs a real colour, a mark, a fill, or caps, not just more weight.

A separator (the middot, a slash) is structure and does not count. A row's title is primary ink and does not count. Everything else does.

**WHAT IT REPLACES.** V4.1 M.3 said "one colored fact inside a grey sub, no more". That was the right instinct pointed the wrong way: it capped the colour and let the grey run. Five screenshots on 2026-09-21 showed where that leads -- "KNOWN · Your Move · Plan My Day" with two grey facts after the state word; a Notes row reading "Javris · JARVIS found 6 · Sep 15" in one grey; "Nothing under it yet" under six goals in a row; "Email" in bare grey under one task and a dotted category under the next. M.3 is superseded: the cap is on the GREY now, and colour is what you reach for when a second fact needs saying.

**WHAT IT MEANS FOR A PLACEHOLDER.** A line that says the row has nothing to say ("Nothing under it yet", "No category") is grey subtext with no information in it, repeated once per row. It is the exact thing the ruling is about. A row with nothing under it shows nothing under it.

**WHAT IT MEANS FOR A DATE ON THE TITLE.** A note made from a meeting used to carry the date in its title AND on its meta line. Once. The meta line already has it.

**ENFORCED BY MEASUREMENT, NOT BY CLASS NAME.** `tools/visual-audit.mjs` check 8 (`grey-twice`) walks every row on every screen it reaches and reads the COMPUTED colour and weight of each text-bearing leaf: achromatic ink between the two ends of the ramp, not uppercase, not on its own fill, not a separator glyph. As of V5.2, weight is not itself a way out -- a bold run in that same achromatic band is still counted. Two of those on one row is a finding, named with the runs it saw. A class rename cannot slip past it, because it never reads a class. `src/laws/subtextLaw.test.ts` pins this section and that check to each other, so neither can be removed without the other noticing.

## §AL. The Capsule, Settled (V5.3, Dave 2026-09-22, chosen from the Control Catalog — every rung, capsule, unanimous)

**THIS SECTION EXISTS BECAUSE THE LAST THREE RULINGS ON THIS CONTROL WERE NOT WRITTEN DOWN.** §O.5 said outlined (2026-08-21). §X2 superseded it with the capsule four days later. §AJ C1 restated the capsule on 2026-09-18 — "34 tall, `--t-meta`, semibold, on press-3. Red when it acts on something." Then, on 2026-09-21, a contrast fix called "Option D" replaced it with a 1px brand ring and was recorded **only in a CSS comment and an audit checklist**. For a day the catalog told every reader the control was a capsule while the app drew a ring. Dave, looking at the shipped app: *"I hate this... the shape sucks too."* and, of the Focus button, *"these were never supposed to change."* An unwritten ruling is not a ruling; it is a thing the next pass will overwrite.

**THE LAW.** Every tappable control that is not the screen's one filled primary is a CAPSULE: a fill, a pill radius, and a label in the action red. It is never bare words (§X) and never an outline. The ring is retired.

**THE FILL IS OPAQUE IN DARK, AND THAT IS THE RULING, NOT AN IMPLEMENTATION DETAIL.** Every `--press-*` token is an alpha, so a capsule's contrast depended on whatever sat behind it. Measured with `--tint` against `--press-3`: 5.16 on the page, 4.50 on a card, **3.12 on a raised surface, 2.55 on surface-3**. That is why this control kept coming back — each pass measured it somewhere different and drew a different conclusion. `--capsule-fill` is opaque in dark (`#17171A`) and reads **4.82 against every ground a pill actually sits on**. Light keeps the alpha, because there it never failed (5.08–5.67 with `--on-light-red`) and an opaque near-white capsule would vanish on a white card. **The two themes have different answers, and assuming they had the same one is what produced the wrong fix twice.**

A 32% black sink also cleared contrast and was rejected: on the pure-black page it composites to black-on-black and the capsule disappears, which breaks §X.

**THE CAPSULE PAINTS 34.** §AJ C1 said "34 tall" and the app painted **16**. `.pill-act` bought its tap target with 9px transparent borders off a 34px border box, leaving 16px of actual fill — which is what Dave saw as *"the words are way too close to the border."* It is 5px off a 44px box now: 34 painted, 44 tapped, the negative margin paying the difference back so no row reflows. A control's stated height is what it PAINTS.

**AND THE RING BROKE A LAW OF ITS OWN.** §AJ R1: every control ring in this app is 0.5px. Option D's was 1px. It could not have been right in any theme.

**WHAT IT BINDS.** `.pill-act` (151 sites), `.row-act` (44), `.chip` (410), `.btn-sm`, `.promo-pill`, `.barbtn` and the round-icon family, the segmented control, and `.quiet-action` — which was swept into the ring rule by selector proximity and never should have been: 43 call sites of a control whose entire job is to be the quiet option. It keeps a plain press fill and secondary ink.

**WHAT IT DOES NOT BIND.** The head action (§O.7) stays bare text — the one sanctioned exception, confirmed three times. **AMENDED 2026-09-26 (the pass-off, item 10): a head that carries TWO actions (the Program page's Reorder and Manage) draws both as 34px `see-all pill-action` capsules on one line; two bare words on one head read as a phrase. A lone head action may still be bare.** Status badges and state words (§AA G5) are not controls and must not start looking like ones; `astra.test.ts` fails the build if a state word ever takes a background or a radius.

**EVERY RULE THAT FILLS A CAPSULE USES `background-color`, NEVER THE SHORTHAND.** The shorthand resets `background-clip` to `border-box`, so the fill paints across the transparent hit border while everything else stays on the padding box. Four rules did this, which is what put a ring inside a red slab on "Start Now" and made Health's hero Start paint ~50px of red, spilling out of its own row.

**ENFORCED.** `src/laws/capsuleLaw.test.ts` pins this section to the CSS: the ring is gone, the fill token exists in both themes, the geometry paints 34, and no rule fills a `.pill-act` with the shorthand. **AMENDED 2026-09-26 (round 3):** the small pill says `box-shadow: none` on its own rule, as the other two capsules do, and every rule in all six stylesheets that reaches a small pill (one that is not also a primary, danger or secondary) fails if it draws a shadow or a border with a width. A transparent hit border is not a ring and passes. **AMENDED 2026-09-26 (round 4):** an outline with a width is a ring too, except on a `:focus-visible` subject (a keyboard focus ring shows only while focus is there), and the background-shorthand check reads the same six sheets with at-rules opened, not two. The next pass that wants to change this control has to change the law and this section with it.

## §AM. The Colour Key (V5.4, Dave 2026-09-22: "The color should be based on what it's showing. Make a color key.")

**THE RULE.** Colour is for MEANING. A thing wears a colour because of what it IS, not because it needs to stand out. If a thing does not mean one of the things below, it does not get a colour -- it takes white when it needs emphasis, and the row's one grey when it does not (§AK).

This is the rule that decides §AM F1 below, and it is the reason the answer there is not "make the numbers red". Red already means something.

**THE KEY.** Eight entries, and there is no ninth. Each was already in the app; none of this is new vocabulary. What was missing was the statement that these are the only meanings colour carries, which is why the same meaning had drifted onto two colours in three places.

| Meaning | Colour | Token | Where it already was |
| --- | --- | --- | --- |
| Done, on track, paid, logged, in range | Green | `--good` | `Done` chips, a met goal, a paid bill, a passing check |
| Needs you soon: due, next, stalled, near a limit | Amber | `--warn` | `Today` chips, `NEXT` on a project, a stalled goal, a full week |
| Late: overdue, over the limit, missed | Red | `--sys-red` | `3d late`, an overdue task, a hot queue, a day count |
| An estimate: a number the app worked out | Sky | `--cat-sky`, worn as `--est-ink` (`#006592` in light, 2026-09-26) | the estimate on a task row, a goal's projection |
| Which area of life this belongs to | the category's own | `--cat-*`, **on the dot** | every category on every row |
| **Tap this** (not a meaning -- an affordance) | Mono: white in dark, #101010 in light (Dave 2026-12-17, ruling 8; it was the brand red) | `--tint` | `Until 8:30 PM`, the nav `+`, links |
| A number with no state, that still needs to stand out | White | `--tx-1` | a balance, a total, a step count |
| Everything else, ONCE per row | The one grey | `--tx-3` | where it came from, a place, a person |

**THE CATEGORY RIDES A DOT, NEVER THE WORDS** (§AJ G4, restated here because it is what lets the key work). If a category coloured its own text, no row could also carry a green or an amber without two hues fighting. The dot carries the hue; the words stay grey; the row keeps its meaning colour for the thing that has one.

**BRAND RED IS NOT IN THE MEANING COLUMN.** `--tint` says "this responds to a tap". Every other red thing on screen opens something. A number that is merely a fact must never take it, or it promises a tap that is not there. This is why a duration is NOT red: four red numbers on one screen, none of which opens anything, was the rendered proof.

**HEALTH KEEPS ITS OWN INKS, NOT ITS OWN MEANINGS.** The gym and health screens run a brighter ramp so a line reads at arm's length between sets. The meanings are the same; only the inks change, and only inside `.ruled.health-ruled` (and `.sheet-scrim > .card`, which is where its sheets render):

- lime `--hl-lime-ink` -- done, logged, in range
- cyan `--hl-cyan-ink` -- now, current, the live set
- amber `--hl-amber-ink` -- next up, over budget, a guard
- violet `--hl-violet-ink` -- a budget or a pairing
- blue `--hl-blue-ink` -- a cool-down

**WHAT THE KEY FIXED WHEN IT WAS WRITTEN.** Three places where one meaning wore two colours:

1. **Over a limit** was `--hl-amber-ink` in one Health readout and plain `--warn` in another, on the same screen. Both are Health, so both are the Health amber.
2. **A hard warning** in a session guard used `--accent-tx`, the BRAND red, which the key reserves for tappable. It is `--sys-red` now, the same as every other late.
3. **A duration** had no colour at all and was bolded in the grey instead -- which is exactly what §AK V5.2 outlawed that morning. Under the key it is sky when the app estimated it and white when it was measured or entered.

**§AM F1 (a number inside a grey line).** Twelve rules brightened a `<b>` inside a quiet line and they disagreed six/six: half went `--tx-1`, half went `--tx-2`, which is the SAME COLOUR as `--tx-3` and so was the one grey made heavier. Settled by the key: the number takes the colour of what it means, and white when it means nothing in particular. Never `--tint`.

**§AM F2-F7 (the rest of the Subtext Catalog, same day).** Rendered from the real components in both themes and picked one at a time:

- **F2, a second fact on one line takes a colour** from the key above.
- **F3, the separator is a middot the CSS draws**, in the structure grey, never a character inside a string.
- **F4, two sizes carry subtext**: 14 (`--t-sub`) for facts, 11 caps (`--t-eyebrow`) for kickers. Eight were shipping.
- **F5, a date or a time on a row is small caps**, the letterform `.urgency` already used, so it survives a row that has spent its grey.
- **F6, one note under a field**: 14px italic. Three classes said it three ways.
- **F7, one section head rule**: `--t-caption` at 700 with 0.1em. Two rules said it two ways and the one the catalog documented was the one that never painted.

**AMENDED 2026-09-26 (the lead, on the sweep's round-1 review).** Settlements that make the key hold where the first pass left it half-applied:

- **Late is red from the first late thing.** The key has no threshold, so the Today late tile is red at any count and the due tile is amber (needs you soon). The tile still does not exist until something has slipped. Law L1 (`laws.test.ts`) now forbids only the BRAND red (`--accent*`, `--tint`, `--on-light-red`) on a lateness class, because lateness in `--sys-red` is the key (late, overdue and missed; missed joined the check on the round-2 review); an unread or behind class takes no red at all, the system red included, because behind is stalled work and the key files that under amber. `browserWalk.test.ts` pins light `--sys-red` to Apple's `#FF3B30` and fails a light rule that steps lateness down to the words red. **AMENDED 2026-09-26 (round 3):** the three laws that say "red" read it from one place now, `src/laws/reds.ts`. The brand red (`TAP_RED`) is every `--tint*` and `--accent*` token, `--on-light-red` and `--danger-tx`, written with or without a fallback (`var(--on-light-red, #B8001A)` is the brand red too), and the brand's hexes; any red (`ANY_RED`) adds `--sys-red`, `--red` and their tints, the red category's inks, and `#FF453A` / `#FF3B30`. The Colour Key reads the first for a fact, L1 reads it for lateness and the second for unread and behind, and the browser-walk law now fails a lateness rule in the brand red in EITHER theme, not only a light one. **AMENDED 2026-09-26 (round 4):** `--red-tint` is the brand red's wash (the tap red at 16% in dark, the words red at 10% in light), not the system red's, so it moved to `TAP_RED`; "`--sys-red`, `--red` and their tints" above means their fills, every `--red*` but `--red-tint`. The late tile, the late urgency chip and Health's crossed guard sat on it; their washes are mixed from the system red now, `color-mix(in srgb, var(--sys-red) 14%, transparent)`, the shared red urgency chip's mix. The shared reds also read `#FF2D3E` (the brand red two points up, a settings link), any listed hex with an alpha pair, and the rgb() and rgba() spellings of every red on their lists. L1 pins both mail rails by rule, in every theme: unread (`.msg-rail.on`) is solid `--tx-1` and no red, due (`.msg-rail.warm`, the sender mark `.mrail.due`) is `--warn-fill`, a wait past helping is `--sys-red`, and no rail rule wears the tap red; its dead-badge check reads `ANY_RED` too. The Colour Key's rule list opens `@media` and `@supports` blocks, as F-04 does.
- **A tap word steps down to `--on-light-red` in light** wherever it can land on a raised grey (Not This One, a source that opens, Clear on a search scope), the same as every capsule label. A head action straight on a tinted banner takes `--tint-on-sheet`, like one on a sheet grey.
- **The key's red on a sheet grey takes `--sys-red-on-sheet`** (the lead, 2026-09-26), beside BROWSER-F-10's `--tint-on-sheet` and for the same reason: a sheet's grey is lighter than the page, and the red that clears AA on the page does not clear it there. `--sys-red` (`#FF453A`) on the dark sheet (`#2C2C2E`) is 4.09:1 at the 14px fact size. The sheet twin is Apple's increased-contrast systemRed in dark, `#FF6961` (4.94:1 on the sheet), and `--sys-red` unchanged in light (settled: light's key colours are Apple's own as text). It cannot go white the way the tap red did, because white is the key's "a number with no state". The rule is `.sheet-scrim > .card .fact.red, .form-sheet .fact.red { color: var(--sys-red-on-sheet); }` in `components.css`, right under `.fact.red`: the Plan My Day load line's overrun and the More Moves sheet's firm wait (both 4.94:1, measured on the real sheet ground), and a task sheet's days late. That last one sat on the sheet's grouped card (`#3A3A3C`), where the twin read 4.02:1, still under AA; it now sits under the When group as the group's footer, on the sheet ground (4.94:1), 8px off the card as a field note is. The settlement that closed it: a red or amber fact never sits on a grey card nested inside a sheet. `browserWalk.test.ts` pins the token, its contrast on the sheet and the rule. The shared reds (`src/laws/reds.ts`) read `#FF6961` as a red with the system reds; the token already was one, through `--sys-red*`.
- **The key's amber on a sheet's raised grey takes `--warn-on-sheet`** (the lead, 2026-09-26), the amber twin of the red above. Plain `--warn` (`#FF9F0A`) clears AA on the dark sheet itself (6.78:1 on `#2C2C2E`), on its grouped card (5.52:1 on `#3A3A3C`) and on an unpicked Plan My Day row (5.61:1), but not on a grey raised a step higher: a picked Plan My Day row lays 14% white over the sheet, `#4A4A4B`, where it reads 4.31:1. The twin is Apple's increased-contrast systemOrange in dark, `#FFB340` (4.96:1 there, 7.81:1 on the bare sheet), and `--warn` unchanged in light (settled: light's key colours are Apple's own as text). The rule is `.p3-row.on .fact.warn { color: var(--warn-on-sheet); }` in `components.css`, beside the picked row's time button: the two placement warnings (outside its work hours, overlaps a flexible block) only ever draw on a picked row. Every other amber fact in a sheet was checked and sits on the sheet ground or its grouped card, where plain `--warn` clears AA, so the twin is worn only where the grey is raised: the event sheet's overlap note and the task sheet's times-pushed footer are on the sheet ground under their group, and the More Moves wait age is on the sheet ground. `browserWalk.test.ts` pins the token, its contrast on the picked grey composed from the tokens themselves, and the rule.
- **Caps is for a label, never a sentence.** An insight's caveat is an 11px caps kicker when it is a short label ("Correlation, not cause"; italic is not a distinction); a source line or a sentence goes under the card as the field note (`.pad-x` > `.input-hint`), the group-footer pattern. The next event's distance ("In 25 Min" since the 2026-09-26 durations ruling; it was "in 25m") and the receipt line are 14px, never caps: in caps, "30M" read as months and a whole suggestion lost half its words to the ellipsis. An event row's provenance takes the task row's 11px caps. **AMENDED 2026-09-26 (round 3):** a task's if-then cue is set apart by its arrow, a MARK (§AK R1), not by caps: a place or an event cue is his own sentence ("after I drop the kids at school"), and in caps it shouted, so it wears the line's own 14px grey. The conditioning receipt's cap ("12:00", "10 × 1:00") is a length that cannot be tapped: a number with no state, so it is white at 14, which sets it apart whatever the format, where caps changed nothing on digits. The Readiness receipt ("Numbers behind each gate are in Settings › Advanced › Learning Lab") wraps instead of cutting off the place it names; every other receipt line keeps its one line and its ellipsis.
- **A fixed dark ground pins the dark inks.** The conditioning clock paints black in both themes, so it declares the dark ink tokens on itself; every label on it measures 12.69:1 or better in light as in dark. It declares the dark theme's Increase Contrast inks beside them too (round 3), because a token set on the face outranks the stronger inks `prefers-contrast: more` sets on the root.

**DAVE'S PICKS, 2026-09-26 ("Dave's pick").** The sweep held sixteen questions for him; he answered all of them. These are settled: never reopen them.

*Named exceptions to the key (kept exactly as they are):*

- **The Now line stays red** (Today and Schedule): NOW, LIVE and the hairline. Today's "Now" is also the one red section head in the app.
- **"More" lines stay grey**: the overflow line under a list ("1 More in Anytime") is quiet, not a tap red.
- **Remember and VIP stars stay yellow**: the Remember star and the Email VIP star stay filled yellow.
- **Your chat bubble stays brand red.**
- **The Account avatar is a red disc, and it is a tap.** It keeps `av-accent`; tapping it opens the app's one action sheet (`RowActionSheet`): Choose Photo, Remove Photo (only when one is set), Cancel. A chosen photo is centre-cropped to a 256px JPEG square on the phone, saved as `ProfileData.avatar`, and drawn inside the same circle on Account and on Today's disc. Removing it offers Undo.
- **The Classify sheet chips keep their colours**, and so does the Exercises list: lime muscles, violet equipment, cyan description.
- **The conditioning clock's round line stays 15px caps**, because it is read across a room.
- **"No undo" warnings stay amber and bold** under a destructive action.

*Changes he chose:*

- **Brain heads are grey.** "Shaping JARVIS Now" and "Needs You" carry `sh2-quiet` like every other head; the C-38 "live top" exemption in LAW 11 is repealed, so Today's Now is the only red head.
- **The Health area card is plain** like the other area cards: no green wash, no green rim, its sub in the area grey, neutral section chips. Its area colour lives on its tile only.
- **Goal and project cards get a footer fade.** A black scrim under the footer (`.bp-card-foot::before`), ramping in over 24px and holding 30%, so the white footer text clears 4.5:1 on every one of the 24 slots (worst, olive, 5.16:1, where it read 2.75:1 with no fade). The top of the card, his sampled gradient and sheen, is unchanged. `itemCard.test.ts` pins it.
- **An estimate in light is a darker sky, `#006592`.** Estimates wear `--est-ink`: the sky slot in dark (unchanged), `#006592` in light (5.74:1 on the light page, 6.41:1 on a white card; Apple's cyan as text read 2.28:1). Worn by `.fact.est`, `.r-est`, the Health estimate chip, the sky stat tile and the Sweep's cost. The sky category slot itself does not move.
- **Show-more labels are tap red.** A fold label (`.exp-more summary`, which the Reminder sheets' `.rem-more` wear, and the Insights table's `.ins-table summary`) opens something, so it wears `--tint`, `--on-light-red` in light, and `--tint-on-sheet` on a sheet grey (the BROWSER-F-10 list). The chevron stays a quiet glyph.
- **Day counts follow the way they run.** In the quiet line a count of days still running ("3 days left", "in 5 days", "ends in 3d") is amber (`.qd-soon`, needs you soon); one that has slipped ("84 Days", "Slid 3d", "59d waiting") stays red (`.qd-hot`, late).
- **Travel is a one-tap fill.** On the Event sheet, last time's minutes for a place are an inline-fix capsule, "Use Last Time's 25 Min"; one tap sets Travel. Forget This Place stays in the menu.

**THIS APPLIES EVERYWHERE, INCLUDING WHAT DOES NOT EXIST YET** (Dave, same day: "Make sure all of these edits are applied to all pages, modals, backend pages, email pages, settings, Brain, etc. Literally everywhere. Text boxes, chat boxes, previews and future additions"). A sweep cannot reach a screen nobody has written. So the key is held by `src/laws/colourKey.test.ts`, which reads every stylesheet and fails on a semantic colour used for a meaning the key does not give it -- a new screen cannot opt out, because the law does not look at screens, it looks at the rules they all share.

## Approved conversions queued behind this catalog (from the 2026-08-18 sweep)

1. Today header counts become tappable pills (sky events → Schedule, blue due → Tasks, red overdue → Tasks overdue).
2. Weather offer becomes an accent offer banner with the sky tile.
3. Email setup empty state gets the Open Connections button.
4. Destructive warnings move inside cards as warn rows with the triangle tile (Advanced, Backup; Backup's paragraph becomes three rows).
5. Chat tile in More goes red.


## AN. One logging flow (Dave 2026-09-26, the pass-off, "worst offender on the whole list, needs to be flawless")

**THE SET BEING LOGGED HAS ONE SOURCE OF TRUTH.** In a live session the numbers about to be written live in one place (SessionScreen's `pending`, a seed from `nextSetEntry` with the typed draft laid over it). The Now row's fields SHOW it, the red button NAMES it ("Log 295 Lb × 3"), and `log()` WRITES it. Nothing else on the screen writes a set: not a row's body (a warm-up with nothing to type is the one exception), not a tick, not Match, not the suggestion. Match and "Use 280 Lb × 5" FILL the fields; the red button logs. Every log shows a receipt with Undo.

**ONE SHAPE FOR NUMBERS.** The Now row is the only place numbers are typed: weight then reps. Up Next rows are read-only and show the numbers they will get plus their Last chip. A Done row opens the Set sheet (the same two fields, How Did It Move?, Skip, Duplicate, Delete). After the plan, the secondary reads "Add a Set" and opens one more Now row; the red button logs it.

**ONE PLACE FOR SECONDARY MOVES.** A labelled tap-red capsule, **More**, on the lift's heading opens one action sheet (Log a Drop, Plate Calculator, Adjust Time, Swap Exercise, Also Update the Program while the day lacks the lift, Skip This Exercise while nothing is logged). Not a bare ···: "Three dots isn't obvious enough but that's the right idea." Equipment and Superset stay as visible chips on the header.

**SUPERSETS.** Every group question is asked of the session's own list (a swapped lift takes its slot's place in the pair; an added lift stands in). Offer, don't drive: mid-round the secondary reads "Next: A2"; a superset rests after the round, at the program's round rest or the shortest rest among its lifts. This Session rows show the A1/A2 pair capsule. Making a pair asks Just This Workout / Every {Day} (Dave 2026-09-21, "ask me each time"); Break Up asks the same two, each with Undo.

**SUPERSETS, AMENDED (Dave 2026-09-27: "I need to be able to merge 2-3 exercises together seamlessly for supersets while logging my workouts. There is no way to do that. It needs to be easy and obvious for users. Also, it does not automatically go back and fourth from exercises during supersets or at least have a button to easily swap").** "Offer, don't drive" is superseded: the session DRIVES. (1) **Picking.** Two doors, one sheet: the **Superset** capsule on This Session's head and the header's Superset chip (Add, or Edit when grouped) open a multi-pick of every lift in the session, the one on screen already picked; the button reads "Pick at Least Two", then "Superset These Two", "Superset These 3". The group becomes exactly the picks (a lift unpicked is released; two left over from an old group stay together). When every pick is on the day it asks Just This Workout / Every {Day}; otherwise it is today's. Break Up the Superset is the sheet's second button. (2) **Rotation.** A logged set in a group moves the session to the next member's turn on its own (A1, A2, A3, back to A1), passing a member with nothing left; the receipt says where it went ("Logged 225 Lb × 5 · Now Barbell Row") and its Undo comes back. A lift added without a plan rotates as far as the group's longest plan. (3) **Switcher.** Under the lift's name, one chip per member ("A1 Bench Press", "A2 Barbell Row"), the one on screen filled; tap another to go out of turn.

**THE PREFILL, AMENDED (Dave 2026-09-27: "autofill while logging during workouts should default to the week prior when there's nothing there and then to the prior set once you are working out").** The first set opens at the last session of THIS workout day that had the lift (the week prior), else the last session of any day, else the plan; every later set opens at the set before. It no longer asks Show Last, which now governs only the Last chips and Match. A field empty last time stays empty (the 2026-09-26 ruling stands: the plan is never layered under it).

**CANCEL WORKOUT (Dave 2026-09-27: "I need to be able to cancel a workout. There's no way to do that once you hit start").** The foot of This Session carries **Cancel Workout** in the destructive ink. It asks first ("Cancel Push Day? 3 Sets Will Not Be Saved", Cancel Workout / Keep Going), then takes the session off the phone with nothing saved, lands on the program page, and offers Undo, which puts the session back exactly as it was.

**A STABLE PAGE.** Nothing above the Now row changes height when a set lands: the rest card sits under the This Session list, the suggestion folds into the Now row. The shell's return pill stands down while a session is open; the session owns the bottom edge.

Laws: `SessionScreen.cta.test.tsx` (field, label and write agree; Match fills then hides; no tick, no row-body write), `SessionScreen.superset.test.tsx`, `groups.test.ts`, `liveGroups.test.ts`.

## AO. The month report carries the whole app (2026-09-26, the pass-off, Insights and Money)

**THE REPORT'S CONTENT COMES FROM WHAT THE APP ALREADY KEEPS.** Under The Month, Worth a Look and Patterns, a section headed **Also in {Month}** carries Money (bills paid, their sum in green, what is still due), Mail (handled, the longest wait on the rail's own ladder, drafts sent unedited), People (reached, who went quiet), Health (sessions, PRs in green, working sets) and Decisions (made, worked, revisited). Each is one Title Case row, one facts line (one grey with its count white, at most one key colour), receipts behind the tap, and an **exit only**: Open Money, Open Email, Check In (the first quiet person), Open Health Insights, Open Decisions. None proposes a rule. One Change remains the report's single proposed change (the 2026-08-25 law stands), and "this app does not keep score" stands: every card is a count with a floor, never a target or a rate. The seal stores these as v4 numbers and ids (`bills`, `mail`, `people`, `training`, `decisions` on `MonthSealData`), defaulted, so July and August render without them rather than with zeros. This Week carries the same lines at week scale (Money, Mail, People, Health, Decided) between Learned and Next, each silent at zero. The hub's four sections are unchanged.

**A LINE UNDER A REPORT TITLE IS A FACTS LINE, NEVER A CAPS SENTENCE.** `.rep-title` is Title Case like every other title (the 2026-08-25 note that called it sentence case is superseded); the sub is `.facts` ("4 This Month" amber, "20 in August" grey with the count white); a sentence-length note ("Cutting is a decision, and it counts") is the card's field note below it; "Tap anything for its receipts" is a 14px field note in the live-metadata ink. Wired by `report.ts` (`ReportFact`), `ReportPage.tsx`, `report.test.ts`.

**THE OFFER PAIR IS ONE PAIR.** The This Week card's Move Two Blocks / No Thanks wear the report's `.rep-one-acts`: two 50px `.btn`s, primary red beside the base capsule with its red label, each starting at its label's width and growing, wrapping to two full rows at type scale 1.4. The "quiet dismiss" intent stays for Today's Check In and the Tasks nudge. A zero on the Next line reads "None of 3h 30m"; a minutes-only length is "45 Min" (`hoursLabel`).

**MONEY, THROUGH THE KEY ONLY.** Each account row's kind rides a dot (green cash, sky savings, blue investment, red credit, graphite other; the words stay the one grey). Paid This Month's total is green (a paid amount). The Tracker row carries this month's net from the tracker's own transactions as its one key colour: "$500 More In" green, "$1,145.68 More Out" red, "Even This Month" white, nothing before a transaction exists; the door's words stay the grey and give way. A credit balance stays white. The balance line is "As You Last Entered It · Sep 18 · 4 Accounts" (the count white) and wraps on the hero card rather than cutting. On the Tracker, In is green only above $0.00; "Available Credit" is the tile's grey with the amount white; the sum tiles wrap rather than lose a digit. Every grey line on these screens is Title Case through `lineCase()`, and a typed merchant, category or goal title is shown Title Case and stored as typed.

**§AP · THE SCHEDULE ROW IS TWO LINES (Dave, 2026-09-27).** His pick C from a rendered comparison of four (the stacked row he photographed, two one-row layouts, and this), after "We have allllll of this room laterally and decided to stack everything on top of each other?" The time and the title share the first line: the title's text (`.sched-t`) ellipsizes and the controls beside it (Overlaps, Join, the notes glyph) keep their place. The facts sit under the title, indented to it, on ONE line of whole facts: state word, category, length, repeat, countdown, then the place; a fact that does not fit drops off the end with everything after it, never as a stub, and only the place shows part of itself (from 56px). The category dot is gone from the line, the rail carries the colour. A proposed row's line leads with PROPOSED, then the category, the way an event row leads with its state word (C-28). Applies wherever `.ruled .sched-row` draws: Schedule's day view, Today's list, Tomorrow, and the rows inside the frozen TV guide (the ticker itself is untouched). Supersedes the 2026-09-21 pick D (the time alone above the title) and the 2026-09-21 "the place wraps" rule. Pinned by `browserWalk.test.ts` "the time and the title share the first line".

## §AQ. Light mode, locked (V5.5, Dave 2026-09-27, colours picked by Dave; the light-mode colour pass-off, final)

**LOCKED REVISION.** Light mode gets its own fixed values; dark mode is unchanged. Supersedes the light values in L2 to L6 and the Astra pass's "Apple light system colours as text" ruling wherever they disagree. Dave's rulings on the values, verbatim: "Readable matters more"; "I want this to look clean. I want everything as close to what I selected and matching while being readable"; "Maintain the vibrant but readable theme"; canvas picked from a live side-by-side of pure white and the Daylight page ("B, pale page #F3F4F9").

**CANVAS.** The page stays `#F3F4F9`; cards are white (`#FFFFFF`) and lift off it by shadow.

**LABEL RAMP (black-based, not dark mode's inverted).** Title `#000000`. Secondary `rgba(0,0,0,0.60)`, exactly as picked: 5.5 to 5.7:1 on every light ground. Tertiary `#8C8C8C`, solid: the nearest to the picked 30% that clears the 3:1 structure bar on every light ground (30% measured about 2:1); words never use it. Quaternary `rgba(0,0,0,0.18)`: dividers only.

**THE FIFTEEN.** Each slot's FILL (dots, fills, badges, tiles) is Dave's hex exactly. Its TEXT ink is the same hue taken down in OKLCH only until it clears 4.5:1 on white, the page, the raised greys and its own 18% chip; a hue that already clears keeps the hex. Its GLYPH ink is taken down only to the 3:1 non-text bar. Coral, purple and grey fills carry white text (black misses 4.5:1 on them); indigo already did.

| Colour | Type glyph | Fill (exact pick) | Text ink | Glyph ink | On the fill |
| --- | --- | --- | --- | --- | --- |
| Red | Chat / JARVIS-made | `#FF3B30` | `#FF3B30` | `#FF3B30` | black |
| Coral |  | `#D92C12` | `#B71B02` | `#D92C12` | white |
| Orange | Gym / Time | `#FF8D0A` | `#9A5305` | `#D37307` | black |
| Sand |  | `#C4994F` | `#865E02` | `#AF8439` | black |
| Yellow | Note | `#FAC800` | `#816602` | `#AA8702` | black |
| Lime |  | `#9EDB43` | `#4E7402` | `#699A06` | black |
| Green | Money | `#26A153` | `#037134` | `#25A052` | black |
| Teal | Person / Mail | `#27CEC8` | `#097370` | `#099C98` | black |
| Sky | Event | `#5CC4F5` | `#036F96` | `#2396C4` | black |
| Blue | Task | `#0A74FF` | `#0259CA` | `#0A74FF` | black |
| Indigo | Project | `#3830CF` | `#3830CF` | `#3830CF` | white |
| Purple | Goal / Insight / Decision | `#9A30CF` | `#8F21C3` | `#9A30CF` | white |
| Magenta |  | `#E03EAA` | `#B50485` | `#E03EAA` | black |
| Pink |  | `#FF6682` | `#BC244D` | `#EE5674` | black |
| Graphite | Grey: secondary text and dividers only, never a category | `#707070` | `#606060` | `#707070` | white |

**THE KEY'S WORDS IN LIGHT.** Done `--good` `#037134` (fill `#26A153`), soon `--warn` `#9A5305` (fill `#FF8D0A`), late `--sys-red` `#FF3B30`, estimate `--est-ink` `#036F96`.

**ALL RED IN LIGHT IS JARVIS RED (amended same day, twice).** Dave first asked for light to follow dark's one-red rule; a single readable words red (`#C0000D`) shipped, and he answered: "I hate it. Make all red Jarvis red." Every red in light is now `#FF3B30`: words, fills, glyphs, chips, lateness, destructive verbs, the category red and the brand tokens (`--tint`, `--accent*`, `--danger-tx`, `--on-light-red`, `--sys-red`, `--cat-*-red`). Washes are Jarvis Red too. Known and accepted by Dave: as small text it reads 3.23:1 on the page and 3.55:1 on a white card, under the 4.5:1 bar. The laws exempt exactly this hex (`JARVIS_RED_LIGHT` in `laws/reds.ts`); never step light red down again without Dave saying so.

**THE NINE OUTSIDE THE FIFTEEN** (amber, rust, rose, plum, violet, cyan, mint, olive, slate) keep their existing vibrant, already-readable light values.

**HEALTH** keeps its own ramp (§AM), unchanged.

**PDF.** The catalog's PDF visual record predates this revision and needs regenerating from this section.

Pinned by `laws.test.ts` (every fill's on-colour, every ink on every ground and chip), `browserWalk.test.ts` (the key's words, the two-tier ramp) and `colourKey.test.ts` (the estimate ink).

## §AR. The approved light palette (Dave 2026-09-29, supersedes §AQ where they differ)

Light only. Dark is untouched. Category identity and action styling are separate roles: `#E42C18` stays the red category's fill; **`#D12416` is the action red** (primary buttons with white text, secondary pill labels and icons, links, the Add plus and word).

| Role | Value |
|---|---|
| Page / cards / neutral pills and badges | `#FFFFFF` / `#F5F6F8` / `#F0F1F4` (flipped 2026-10-03, see §AT; was `#F5F6F8` / `#FFFFFF`) |
| Text: titles and important values / supporting / quiet labels | `#111318` / `#363A43` / `#515661` (all opaque) |
| Decorative dividers / control outlines / focus ring | `#E1E4E9` / `#737985` / `#111318` |
| Completed | `#037134` on `#E5F3EA` |
| Warning (Stalled, Overdue, late) | `#9A5305` on `#FFF0DB` |
| Health lime: number ink / decorative fill / reference-range tint | `#4E7402` / `#9EDB43` / `#E7F1DC` |

- Secondary pills (Start, Snooze, Add, View Email, Reply) are `#F0F1F4` with an `#D12416` label. Neutral controls (Area, Group, Reorder, Manage) are `#F0F1F4` with `#111318`.
- The Focus button carries no count (Dave 2026-10-03: "just have a red Focus button"). It is the bullseye and the word. Red in light; dark keeps its neutral capsule with the red word.
- TODAY and TOMORROW badges are neutral. Amber is only for real warnings. "JARVIS Found N" is one `#363A43` phrase.
- Area tiles keep their fills; the icon is white where white clears 3:1 against the fill, else `#111318` (orange, sky, pink, yellow, teal, lime, sand take the dark icon).
- Health metadata pills and facts are neutral. Lime carries numbers as ink `#4E7402`; the bright lime is a decorative fill only. This also settles the `#A6FF00` / `#9EDB43` mismatch: `--hl-lime` had been pinned equal to dark's `#A6FF00` in light.
- Project cards carry a dark scrim (42% top, 30% foot) so white words clear 4.5:1 on every slot, with no text shadow.
- Reminder rows carry the same hairlines as every other list.
- Type (light only): weights step down one notch (bold 700, semi 600, medium 500, regular 400; nothing at 800), page title 32, body 16, supporting 15, task and note names 17.

**Known contrast pair under 4.5:1:** the red category's text on its own 18% chip, `#D12416` on about `#EFCECF`, 3.62:1. Recorded rather than altered because the ink is the approved value.

Pinned by `reds.ts`, `browserWalk.test.ts`, `laws.test.ts`, `capsuleLaw.test.ts`, `colourKey.test.ts` and `healthSkin.test.ts`, each amended with this date.

## §AT. The light-mode flip (Dave 2026-10-03, from the approved "Light Mode Flip" preview)

Light only. Dark is untouched. The page and the cards swapped, then the same day Dave said "the white isn't white enough" and the whites were finished: **the page is `#FFFFFF`, cards are `#F5F6F8` (a fainter `#FAFAFB` was tried and dropped: 1.04:1 against the page was too close to white), and the surfaces that float over the page are pure `#FFFFFF`** (tab bar, sheets, modals, the JARVIS dock). Nothing else in §AR moved: text, dividers, control outlines, the focus ring, the action red, status colours and the neutral pill `#F0F1F4` are as approved.

- Where it lives: `--bg` `#FFFFFF`, `--surface-1` and `--surface-2` `#F5F6F8`, `--nav-bg` `#FFFFFF` and a lighter `--shadow-card` in the light block of `jarvis-design-system.css`; the forced `html`/`body` ground; `.card`; the classes that hard-coded a ground and so did not follow the tokens (`.promo-card`, `.mode-card`, `.mode-card.mode-hero`, `.launch-row` at `#F5F6F8`; `.voice-bar`, `.voice-search`, sheets (`.sheet-scrim > .card`) and `.modal` at `#FFFFFF`).
- Why `--surface-2` stays the card tone and sheets are set directly: `--surface-2` also grounds inputs, stat tiles and editors, and a white tile on a white page would vanish.
- What it measures (contrast ratio, 1.0 is invisible): card against the page 1.04 (carried by a light shadow), grouped rows against their white sheet 1.13, a neutral chip against its card 1.08.
- The card shadow is a 1px hairline at 16%, `0 1px 2px` at 6% and `0 6px 16px` at 5%. The wide halo is light so it stops tinting the white page around each card; the hairline is what keeps a `#F5F6F8` card readable on white (a card is only 1.08:1 against the page, so the shadow is its outline).
- Found by the independent review of the flip and fixed with it: the top bars (`.pagebar`, `.nav-bar`) were still the old near-gray and are `rgba(255,255,255,.86)`; the Life header search field and options button take `--surface-3` so a field shows on white; plain monthly-report tiles take `--surface-3`; the Return pill and the anchor-guard dialog are `#FFFFFF` like the other floating surfaces.

## §AS. The warm-up is a side of the Now card, not a set of rows (Dave 2026-09-29; amends D3-A, Training Catalog V2)

Dave: "Edit the warm up feature. It is way too complicated. It seems like it's on some automode but it's a huge pain to deal with. I should also be EASILY able to mark sets as warm ups and vice versa."

The old model drew the ramp as dashed "Warm-Up" rows under the logged sets and counted them off by how many warm-ups had been logged. Two warm-ups of his own (180 x 8, 270 x 6) left the ramp's 160 x 5 and 225 x 3 on screen, offering weights he had already passed. The new model, in one paragraph:

- **The ramp is a suggestion.** `rampFor` (still derived from the plan's first working weight, still only when the exercise has Ramp on, still never stored) feeds the single Now card. `SetEntry.warmup` stays the only flag; no data changes.
- **The Now card has a Work | Warm-Up pill** (the app's own `.segmented`, on the Now row, one tap). The mode is part of the draft (`SetDraft.warm`) and survives typing; the red button says "Log Warm-Up 160 Lb × 5" or "Log 270 Lb × 5" and writes `warmup: true` or nothing. Only the red button logs.
- **Which side it opens on** (`ramp.ts startsInWarmUp`): Warm-Up while the ramp is on, no working set has been logged and a ramp step remains; Work otherwise. The step is `nextRampStep`, the first ramp weight strictly above the heaviest warm-up logged, so it follows what was lifted and not how many were logged. Warm-Up with no step to offer (`warmupSeed`) repeats the last warm-up, else half the working weight on the rack (never under the bar), else the bar. Always editable.
- **Any logged set converts both ways in the Set sheet** ("Warm-Up Set" switch at the top; Save writes `warmup`). The row's name ("Warm-Up" or "Set n") and the work sets' numbers are derived, so converting renumbers for free; PRs, tonnage and Last already skip warm-ups (`scoreOf`, `setVolume`).
- **Unchanged:** the dashed Up Next rows for the remaining working sets; the program day's Warm-Up checklist (`showWarm`, `warmDone`); the ramp switch in the exercise sheet.
- **The suggestion line** (Suggested 595 x 2 over Last 270 x 5) was a bug, not a policy: `suggestFor` read the newest session of the lift on any day while the Last line and the prefill read this workout day's own previous session first. It now takes the same day first (`preferDayId`), converts a session logged in the other unit, and offers nothing when the heaviest set is more than 1.5 times the median of the tops before it.

Pinned by `ramp.test.ts`, `SessionScreen.warmup.test.tsx`, `SetSheet.warmup.test.tsx`, `SetStrip.grid.test.tsx`, `progression.test.ts` and `laws/oneFlow.test.ts`.

## §AT. Feedback Style: acknowledge, do not reward (Dave-approved 2026-10-04, from the ADHD Reward Design Brief)

Not a reward system. A motivation-and-feedback layer on the Start flow whose defaults are small and honest, with every louder thing a choice.

- **The flow.** Start shows one clearly identified next move. `Mark It Done` ticks that exact step (`TasksService.setStepDone`, which refuses when the words or place differ, and reports `changed:false` on a repeat, so a second tap, a retry or a second device is never a second credit). Effects and the acknowledgment follow the local write and fire only when state really changed.
- **The acknowledgment is state, not a toast.** One line in a polite live region ("Step Done · 1 of 4 Complete") that stays until the next action, with `Undo` that puts back the exact prior list (and only while the list still equals what the tick produced). It never covers or replaces the primary button. The last open step shows "Nothing Left Here"; the task itself closes only by its own `Finish This Task`, so there is never a second completion.
- **Make this smaller / Edit This Move.** The person's own smaller move is inserted in front of the step and becomes the next move; nothing is authored by the app. Done steps are history and are not edited.
- **Worked on It** is `TaskData.worked` (capped at 30, the same note inside 30 seconds is one entry). It touches no step and not `done`. **Done for Now** saves the stopping point with no reason asked and no failure words. Resume shows "Last Worked on Yesterday" as a plain fact.
- **Settings, Feedback Style** (per account, `SETTING_FEEDBACK`): Celebration Off / Gentle (default) / Expressive; Motion Follow System / Reduced; Completion Sound off; Haptics off; Encouragement Brief Factual / Warm / Minimal; Accountability Private (the only v1 value). **Quiet Today** is per device (`jarvis.quiettoday.v1`, the date it was set for) and ends itself at midnight; it silences pulse, burst, sound and tap and nothing else.
- **Gentle** is the checkmark plus one 200ms pulse on the check and a 260ms fill on the progress bar. Expressive keeps the older 420ms pop and the 8-dot burst. Off and Quiet Today draw neither. `html[data-celebrate]` and `html[data-motion]` (set by `FeedbackProvider`, with a `prefers-reduced-motion` fallback in CSS) decide; reduced motion removes every pulse, burst and transition the feature owns.
- **Never.** No score, level, points, badge, leaderboard or rank; no counter that resets to zero or decays; no random or mystery reward; no overdue counter as a lead view; no shame in the words; no celebration that delays the next action; no setting that can hide the plain sentence saying what changed. Pinned by `laws/feedback.test.ts`.
- **Not in v1.** An independent volume slider, optional progress rings, and a lighter-touch way to see history. TaskSheet step ticks remain local until Save.

Pinned by `encourage/*.test.ts(x)`, `tasks/progress.test.ts`, `tasks/stepWriters.test.ts`, `tasks/TasksFlow.feedback.test.tsx`, `tasks/screens/StartScreen.feedback.test.tsx`, `settings/FeedbackStylePage.test.tsx` and `laws/feedback.test.ts`.

## §AY. The warm palette and the craft tokens (Dave 2026-10-05, locked; supersedes the neutrals of §AQ, §AR and §AT, and every dark grey above)

"Everything should look PERFECT." The neutrals warm up around the brand red; nothing semantic moves. Where it lives: the token blocks of `styles/jarvis-design-system.css`; pinned and measured by `laws/warmPalette.test.ts`.

- **Light.** Page cream `#FAF6F0` (never stark white as the dominant field). Cards `#FFFFFF`, raised and secondary `#ECE5DA`, dividers `#E6DED2`, chrome (tab bar, top bars, sheets, modals, menus, the dock) white `#FFFFFF` (`--chrome-bg`). **Every light-mode card, sheet and modal is white (Dave 2026-10-05: the Brain Explore card read cream; "all light-mode card, sheet and modal surfaces are white, no exceptions")**; what sits on a card or sheet and must still read (fields, tiles, a hovered row, a schedule hold, the body map, a ghost chip) takes the warm well `#F3EEE6` (`--surface-2`, `--well`). Ink `#1F1A16` / `#4A423A` / `#5E554C`, structure `#7A7068`, control outline `#7A7068`, focus ring `#1F1A16`. The capsule fill is `#F2EDE4`, the darkest warm fill the action red still clears 4.5:1 on. The card is the darkest a card can be for the same reason.
- **Dark.** Page warm charcoal `#1C1917`, never pure black. Card `#201C19` (under the brief's `#26221F`: the brand red as words must clear 4.5:1 on a card, `#201C19` reads 4.56 and `#26221F` reads 4.25; no sheen on it for the same reason), sheet and field `#2C2723`, raised `#36312D`. Hairline borders warm white at 8%. Ink `#F7F1EA` / `#D6D0CA` (one grey), structure `#948B84`. The capsule fill is opaque `#141110`, 5.07:1 with `--tint` on every ground.
- **Brand red `#FF2B3C` is exactly as it was** (light action red `#D12416`, `--tint`, `--accent-glyph`). Semantic colours unchanged: amber due, red late or destructive, green done. The one change to a hue token: light lime ink `#4E7402` became `#4A6E02` so it still clears 4.5:1 on the warm raised surface.
- **One radius language.** Cards and sheets 24 (`--r-card`, and `--r-lg` and `--r-xl` map to it), fields, chips and menus 16 (`--r-field`, `--r-md`), pill buttons fully round, a card inside a card `--r-inner` 16.
- **The 8pt grid with air.** 8, 12, 20, 24, 32. `--s-4` moved from 16 to 20 because about 180 rules use it as the screen edge AND as a card's inset, so one token keeps every head, card and row aligned; `--s-5` is 20, `--s-6` and `--s-7` are 24. New code reads `--screen-x` (20), `--card-pad` (20) and `--section-gap` (32).
- **ONE shadow.** `--shadow-float`: warm brown at 8%, blur 24, y 8 (dark raises the alpha to 36% of a warm near-black, because 8% is invisible on charcoal). For what floats only: sheets, menus, toasts, the dock, a card being pressed. A card at rest has none (`--shadow-card: none`); it separates by surface tint and a warm hairline. Rings and a dot's own glow are not shadows.
- **Type warmth.** `--f-display` (`ui-rounded`, `SF Pro Rounded`, then the system face) for page titles, the greeting and hero numbers; tabular figures on every time, amount and count. No weight or size moved.
- **Motion.** Press feedback `scale: .97` on a spring (`--ease-press`) over 160 ms for capsules, `.btn`, `.chip`, `.see-all` and the tab; a checkbox gives to `.88`, a wide row or card to `.985` (and a card lifts onto the one shadow). Entries 260 ms ease-out. All of it uses the individual `scale` property (a swipe's inline transform on the same row is never overwritten) and sits inside `prefers-reduced-motion: no-preference` and `html:not([data-motion="reduce"])`.
- **Celebrations vary** (§AT stays whole: the reward is certain, only its form changes, nothing random). Three forms take turns in a fixed order and never repeat back to back (`encourage/effects.ts`, published as `html[data-cv]`): Gentle is the pulse, the tick drawing itself on, a soft ring; Expressive is the dots, a ring that opens while the tick draws on, diamonds and a lift of the row. Each under a second, none under Reduce Motion.
- **The chrome is a faint warm material.** The tab bar and top bars are `--nav-bg` over a 22px blur with a hairline highlight; sheets are 94% of their surface over a blur. No layout change.
- **The Schedule month's picked day is a circle** (Alfred 2026-10-04: the white rounded rectangle covering the cell).

## §AU. Pearl Glass, light only (Dave 2026-10-05: "I like the pearl effect"; haze Sunrise; finish Ultimate, all of it)

The page stays white and the cards stay the grey they were (#F5F6F8, the one-grey ruling). What changed is the light on them. Everything lives in `styles/glass-light.css`, every selector under `html[data-theme="light"]`, so dark is untouched. `laws/glass.test.ts` pins it.

- **The card**: the same grey wash, with a bright edge at the top left, a cooler edge at the bottom right, a curved highlight, a hint of thickness at the foot, and layered cool shadows. Built from background layers and inset shadows, so no card gets `position` and nothing absolutely placed inside one moves.
- **The haze**: coral, amber, sky and mint, fixed behind the scroll so content slides over it, with a fine grain so a phone does not band. **No purple, ever**: coral and blue blend to lavender where they overlap, so they sit at opposite corners. The law rejects any blue-violet colour.
- **The chrome**: tab bar is a floating white-glass capsule with a red glow under the active tab; the dock and its round buttons are white glass; the sheet is real glass over a neutral dimmer.
- **The red** is still `--accent-fill`, now lit on top and shaded at the foot with a warm glow (derived from the token, no new red hex). Icon discs, the mic and the done ring carry the same finish.
- **Decisions that differ from the preview**: no `backdrop-filter` on cards, chips or the dock (they sit on a smooth haze, so a blur changes nothing you can see and costs a layer per card; blur stays only on the sheet and the existing tab bar); no entrance animation on screen open (Dave 2026-07-29: cards replaying their entrance on a tab switch read as jank, so the existing boot-only stagger stays the only entrance).
- **Press feedback**: pills, tabs, the dock and primary buttons scale to 0.965 under the thumb; off under Reduce Motion.
- **Not touched**: the TV guide (`.sched-ticker`), the type scale (only the Today greeting's tracking), any dark rule.

## §AV. Dark Polish (Dave 2026-10-05: "I'm not unhappy with the dark version as is ... black and red and white are the Jarvis colors")

A finish, not a new look. `styles/glass-dark.css`, every selector under `html[data-theme="dark"]`; light untouched. `laws/glass.test.ts` pins it.

- **Palette**: black, red and white only. Every literal colour is a neutral; the only hue is `--accent-fill`, through `color-mix`. The law rejects anything else.
- **The ember**: one faint red glow in the top corner and a fainter one low on the left, eased over six stops so neither has an edge. Fine light grain so it does not band on an OLED.
- **Cards** stay where and what they were (charcoal glass): a finer lit edge, a soft curved highlight, a little depth at the foot. No blur on cards, chips or the dock.
- **Red**: Start Now, Focus and the mic lit on top, shaded at the foot, a warm glow on black. The active tab's icon glows faintly red.
- **The tab bar stays docked**; the sheet is dark glass with a hint of red.

## §AW. Quality pass, both themes (Dave 2026-10-05: "push it to the max ... don't change anything, just enhance")

Same colours, sizes and places; finer rendering, in a block at the foot of each glass file:
glows eased over six stops; grain drawn at twice the density and shown at half size; on retina every lit edge is one device pixel (0.5px); a specular band on the red buttons and a hairline of depth under their words; a press dims a touch as well as giving; the Today title set with optical kerning.

## §AX. The button finish, one per family (Dave 2026-10-05: "make sure it's uniform everywhere ... no bugs, no conflicts")

The first finish drew a second pill behind Start Now, Read and Wrap Up. `.pill-act` paints at 34px and takes taps across 44px with transparent borders and `background-clip: padding-box`; the gloss used the `background` shorthand (which resets the clip) and an outer box-shadow (drawn around the 44px box). Fixed at the root, in a single section at the foot of each glass file:

- **Red family** (one gloss): `.btn-primary`, `.pill-act.pill-go`, `.plan-cta`, `.mode-hero .mode-go`, `.hdr-controls .tasks-focus`, `.convo-send`; plus `.row-act` (Today's Focus) in light and Health's `.ruled .h-hero .pill-act` in dark, where each is already solid red.
- **Quiet family** (own fill kept, lit top, soft shadow, no ring per §AL): `.pill-act:not(.pill-go)`, `.see-all.pill-action`, `.btn-sm`, `.btn-secondary`, `.sched-badge-btn`, `.sched-join`, `.note-conn-add`, Health `.h-add`, `.promo-pill`, `.hdr-opts`, `.hdr-add`, `.quiet-action`, `.ticker-toggle`, `.dd`; plus `.row-act` in dark.
- **How**: colour is never touched (longhand only, the highlight layered with `background-image`), the clip restated as padding-box, inset shadows only, and anything outside the pill is `filter: drop-shadow`, which follows what is actually painted.
- **Not buttons, left alone**: `.notice-dismiss` (the swipe rail), chips, selection boxes, avatars, chat bubbles.
- `laws/glass.test.ts` holds it: no shorthand and no outer shadow on any `.pill-act` rule, identical family membership in both themes except the documented per-theme pair, no ring on a capsule, Dismiss untouched. A mutation check confirmed the law fails on the original bug.

**Addendum to §AX (2026-10-05): the stepped-down button stays grey.** `.plan-cta.plan-cta-ghost` (Plan My Day / Plan Tomorrow beside a red primary) is the quiet family, not the red one. The first finish matched every `.plan-cta` and painted it red under black text. Red buttons are red with white text, everywhere; a button that steps down keeps its grey and its ink so the primary beside it stays the only red. `laws/glass.test.ts` refuses a ghost in the red family.

## §AZ. One card colour, filled icons (Dave 2026-10-05: "All icons should be colored in and all cards should be the same color")

- **Cards.** The glass pane in both themes (`--gl-pane`, `--gd-pane`) is now fully opaque. It was translucent, so the Sunrise haze showed through and tinted a card beige or blush depending on where it sat on the screen. Same grey (light) and charcoal (dark) as before, now identical on every card, every screen. `laws/glass.test.ts` refuses any pane stop with alpha below 1.
- **Icons.** Every icon with a filled twin now shows filled at rest, in both themes. This reverses the same-day D3 ruling (outline at rest in light). Exception: a toggle that is OFF (`aria-pressed="false"` or `aria-selected="false"`) shows the outline, so on versus off still reads. Controls with no filled twin stay outline: search, lightning, chevrons, the ellipsis. The law checks the four rules in `components.css` section 4.

## §BA. The day ring opens onto the day (Dave 2026-10-06)

The hero ring is a button. It opens `DaySheet`, a bottom sheet of the tasks the ring counts (`countsForToday`, the one rule, so the sheet and the number cannot disagree): **Still Open** on top, **Done** below. Each open row has the check (Done) and the row's quiet text verb **Tomorrow** (no capsule on a row); the row is the door to the task. The evening's ring inside How Today Went stays a receipt. The counter itself is Dave's "accurate" and is unchanged.

**Addendum to §BA (2026-10-06, found on the live build).** In the evening the hero ring is gone (it lives inside How Today Went), and the header is the plain line "N Done Today". That line is now the door: it is a button with a 44px hit area and opens the same `DaySheet`. The first release made only the daytime ring tappable, so the evening, when Dave opens the app to see how the day went, did nothing on a tap. `DayRing.sheet.test.tsx` holds both doors.
