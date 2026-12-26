# The Briefing: four directions to pick from (26 December 2026)

Alfred's order: real renders of the Briefing at 430, a few directions, for Dave to pick from. Nothing here is live. The Briefing on the
live app is as it was, and stays so until Dave picks.

These are the running app: its own shell, type, icons and records, in Carbon, the app's own pure black and white palette. The sample
records are the demo's, not Dave's. Chromium at 430 wide, not an iPhone. `-phone` is one screen, `-whole-page` is the page to its end.

## What is wrong with it now

`briefing-today-as-it-is-*`. It is a list of kinds: goals, then projects, then health, then money. Everything is one size, so nothing
leads. It sits under a list called Needs You, so it is never the first thing seen, and what is behind looks the same as what is fine.

## The four

| | What decides the order | Best when he wants |
| --- | --- | --- |
| **A, The Read** | HAiGEN says it in four short paragraphs. What is first is said first. Every underlined name opens its record. | To be told, in twenty seconds, with nothing to scan |
| **B, By When** | Time, and only time. Late and due first, then today by the clock, tomorrow, later this week, then work with no date. | To see what is coming |
| **C, Stuck or Moving** | What each thing asks of him. What is stuck says why. What is moving shows how far, on the line under its own name. What is steady is one sentence. | To know where to push |
| **D, By Area** | His areas of life, the one that needs him most first. Each opens with one sentence, then its next steps. | To think in Work, Family, Money, Health |

P1's pick is **C** (it is the one that tells good from bad at a glance, and it is short), with A's first two sentences as its opening
if he likes how A talks. The choice is his.

## The same in all four

- **It is its own page**, called The Briefing. Needs You stays the list to work from; the Briefing says how many wait there and opens it.
- **It turns over at six in the evening.** Morning leads with today. Evening leads with what got done and tomorrow (`-evening-`).
- **It says only what the pages say.** One reading (`read.ts`) of the same rules Goals, Projects, Schedule and Money use. No model writes
  it, so it works with AI off and cannot make anything up.
- **Every line opens its record**: a task or event in its sheet with Mark Done and Move to Tomorrow, a goal, project or bill on its page.
- **Colour only for late and due.** In D, an area keeps its own mark. No boxes.
- An empty section is not drawn. With nothing at all, the page is its name and one sentence.

## Not in these pictures

- Large text, and a day with nothing on it. Both are checked when the pick is built.
- Health and money lines, promises with no day, and pinned notes: the demo has none this week. Whichever he picks carries them (they are
  in the live Briefing today and are not dropped).
- Where the page's line goes in the menu. The menu is Duet's; one line under My Day is the ask.

## Building the pick

`directions.patch` is all four as real components on the app's own services, on top of `c7ab4a66`. It is a scratch build: the pick is
built from it with tests and its own journey, and the other three are dropped.
