# A new best is gold, not brown (26 December 2026)

Dave, on a screenshot of his live workout, the row "Set 5, 320 × 1, New Best": "This should be more gold. That's brown."

## What was wrong

In light mode the number and the words "New Best" were drawn in the palette's achievement tone after it had been darkened until it passed the
app's 4.5:1 contrast rule. On his palette that came out as #895A0B. A gold made that dark is brown. Dark mode was not affected: it was already
a clear gold (#F3CB76 on his palette) and is as it was.

## What changed

- In light, a new best is one gold on every palette: **#B88A00**. Hue 45, fully saturated, no wash, no glow. It is in the same family as the
  palettes' own achievement golds (#B68318, #B78417, #B48117), a little yellower so it cannot read as orange.
- A PR's words now read the same ink (they were #6B5000 in light, browner still, and #FFD60A in dark, a second, yellower gold).
- The Coach and Client page's "Best" reads the same ink (it read the palette's darkened tone directly).

Every place checked, all on the one ink now:

| Where | What is gold |
| --- | --- |
| The page he logs on | The set's numbers and "New Best" |
| The finish page ("Finish Pull Day?") | The number on each New Best line |
| Session Summary | The number on a lift that set a new best |
| An exercise's page | "Best" and its number, and the PR word on a picked point |
| Insights | The biggest gain and each gain line |
| Coach and Client | "Best" on a client's lift |

Left as they were: the filled PR mark and the PR bars on an exercise's chart. They are a fill, not words, and were already a bright gold
(#E0A800) of the same hue.

## The trade, said plainly

#B88A00 measures 2.6:1 on the lightest pages, under the 4.5:1 the app holds its words to. There is no gold that passes 4.5:1 on a light page;
the ones that do are brown. The number stays bold and "New Best" is written beside it, so the colour is never the only thing that says it.
`laws/workoutColourCode.test.ts` now holds the light gold to being gold (its hue, its saturation, how light it is) and to a floor of 2.6:1,
with his words. Dark is still held to 4.5:1.

## Not changed, and noticed

On the page he logs on, the outline round the set he is on and the mark for the current set in the strip at the top are the palette's own
signal colour (#805616 on his palette). That is a different colour with a different job, and he did not point at it. It reads brown beside
the new gold. It was left alone.

## How it was checked

- The real app at 430 wide in Chromium, light and dark: a workout started, two sets logged over the old best, the finish page, the summary,
  the exercise's page. Every marker's drawn colour was read off the page: rgb(184, 138, 0) in light, rgb(243, 203, 118) in dark.
- Seen on the page: the page he logs on, the finish page, Session Summary, and "Best" with its number on an exercise's page. Checked by
  their rule and not seen drawn, because the demo data draws none of them: Insights' gain lines, Coach and Client's "Best", and the PR
  word on a picked chart point. All three read the same ink by name. The "2 PRs" count on an exercise's page is grey, as it was.
- Pictures: `new-best-gold-2026-12-26/new-best-before-430.png`, `new-best-after-430.png`, `exercise-page-after-430.png`.
- The laws, training, insights and palette tests, the type check and the catalog gate.
- Chromium is not his iPhone. The colour is the same number on both; how it looks on his screen is his to see.

## Live

Landed on main as `132592ee`; the live site reports build `132592e`. Its own stylesheet gives the best's ink as #b88a00 in light and #f3cb76
in dark, and draws the row's number and "New Best" in rgb(184, 138, 0), bold, no shadow. Picture: `new-best-gold-2026-12-26/live-row-430.png`.
That picture is the app's own row markup drawn by the live site's stylesheets at 430 in Chromium. His signed-in workout cannot be opened from
a code seat, so the row on his own phone is the one thing not seen.
