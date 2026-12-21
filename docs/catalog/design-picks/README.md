# HAiGEN design picks F1 to F7, rendered in the real app (21 December 2026)

Dave picks from pictures, never from words (Alfred, 20 December). These are the options of F1 to F7 from
`docs/catalog/HAiGEN-DESIGN-SYSTEM.md`, each one a real screen of the app at phone width (390), in the proposed form.

**Nothing about the live app changed.** Every picture was taken from the real app running locally on its demo data, in a browser,
and staged there for the picture only.

## How each picture was made

1. The real app was run on its demo data (`DEMO=1 npx vite --port 5199`) and opened at 390 by 844, at 2x.
2. The real screens were used as they draw today: the conversation, Home's Needs You, The Briefing and While You Were Away, the TV
   guide from Full Day, Schedule, and Life's areas. HAiGEN's answers in the conversation are the app's own: the questions were asked
   through the real talk bar ("What's due today?", "show my week").
3. The proposed form was then staged on those real screens in the page: the top bar, the sidebar, the "Conversation" back, and the
   day message (Home's real sections moved into the conversation). These parts are new, so they are drawn from the palette's own
   colours (`--hg-*`). Nothing else was restyled. The one exception is F2 A and F5 A, where the grey answer bubble is taken off,
   because that is the option.
4. The scripts are in `how-these-were-made/` (`stage.mjs`, which uses `cat.mjs`). Run them against the demo server with
   `node stage.mjs dark <folder>` and `node stage.mjs light <folder>`.

The sample data, counts and names are the demo's, not Dave's.

F7 (Dave's addition of 21 December, the agents' conversation) uses the real Room screen (`hub/RoomScreen.tsx`) with five sample
messages between Dot, Duet and him, written for the picture: the demo cannot reach the server, so it has no Room of its own. Every
pick was rendered again in the same run, so each sidebar now shows The Room under Assistants.

Some sidebar entries are labels for things that do not exist yet: the past-day conversations, and in F6 C "A Topic You Started" and
"Another Topic". The renders do not claim them as real data.

## The folders

There is one folder per pick. Each folder has:

- `<pick>-side-by-side-dark.jpg` and `<pick>-side-by-side-light.jpg`: every option of the pick next to the others, labelled.
- `<pick>-<option>-dark.jpg` and `-light.jpg`: each option alone, at full size (780 by 1688).

| Pick | Options | Recommended, or Dave's answer |
|---|---|---|
| F1 The main screen | A the day arrives as HAiGEN's first message (A-more is the same screen scrolled to The Briefing and While You Were Away), B a quiet start like ChatGPT, C today pinned above the conversation | Signed: A (Dave, 20 Dec) |
| F2 HAiGEN's voice | A HAiGEN writes on the page, B bubbles both sides as today | Signed: A (Dave, 20 Dec) |
| F3 The sidebar | A the map first, B conversations first like Claude, C two tabs, **AB A and B combined** (Dave's write-in "Can we combine a/b?": the main conversation and New Chat on top, his separate chats under them as F6 was ruled, then A's whole map; AB-more is the same sidebar scrolled to Your Life) | Open: Dave signs AB off from the picture |
| F4 How a place opens | A full screen over the conversation, B a panel rising over the conversation | Signed: A (Dave, 20 Dec) |
| F5 "Show my week" | A HAiGEN answers with a card and Open Schedule, B it opens Schedule | Signed: A, with his note that the card carries the way to the full page (Dave, 20 Dec) |
| F6 Conversations | A one conversation forever, B separate chats like Claude, C today's conversation plus topics | Settled by Dave (20 Dec): "Can it be like muse? A main chat but can create separate ones if necessary?" |
| F7 The agents' conversation | A a switch under the top bar, HAiGEN or Agents (A-hidden off, A-shown on), B an Agents switch that sets the Room into the conversation, C a live line from the Room with a switch (C-opened: tapped, the Room as a place) | A |

## What a picture can and cannot show

- **F1 A, the TV guide.** It is the real guide, frozen and unchanged, moved into the day message. In a still picture it does not move.
- **The phone draws differently.** These pictures come from Chromium on Linux, which does not have the iPhone's font fallback, so
  text can wrap a little earlier here than on the phone.

The sidebar labels "A Chat You Started" and "Another Chat" in F3 AB are placeholders for chats he starts, not real data.
