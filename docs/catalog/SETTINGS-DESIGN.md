# Settings, from scratch: the design waiting on Dave's sign-off

Dave, 24 December 2026, through Alfred: "I don't think you guys have thought about settings. It's huge, absolutely huge for an app like
this. What would be the absolute best settings we can fucking have?" And his ruling the same night: "the amount of power the user allows
the app and the AI agents to have, that's what it should boil down to. I don't want to fucking decide that for people."

**State: picked by Dave and built, 25 December 2026.** He was shown today's four pages (A) beside these (B) and answered "Build B" at
12:08 PM Eastern. What was built, and what was left out, is in "What was built" at the end of this file. The sign-off page
is the artifact "HAiGEN Settings, for Sign-Off" (seven pages at 390, light and dark, the app's own parts, sample data). The pages' source
is kept beside this file (`settings-next/pages.tsx.txt`, with its bench) and goes back under `jarvis-app/src/settings/next/` to be built.

## The shape

The front page asks five questions in a person's words, and every line says where it stands (the phone-settings pattern: status under
the title, under a dozen lines, search on top).

| Group | Line | What it holds |
|---|---|---|
| Power | What HAiGEN May Do | The app's own actions, each in Never / Ask Me / You're Free. The floor. What it did without asking |
| Power | Your Assistants | One page each: its tiers, what it sees, what it checks, when it may buzz, what it knows of itself |
| Attention | When It Interrupts You | This phone, what buzzes, quiet hours, catch-up |
| Knowledge | What It Sees | What the AI may read, what each assistant sees, what never leaves |
| Knowledge | What It Remembers | What it learned, where each came from, pause, forget |
| Feel | How It Talks, How It Looks | Tone and length; today's Appearance and Feedback Style |
| You | Account, Connections, System | As today |

## The rules inside it

1. **Three tiers, per action, per actor, per user.** His tiers are the whole vocabulary. Grouped by freedom, the form he already picked
   (`ByFreedom`). Deny beats ask beats allow when two rules meet.
2. **A floor no setting lowers.** Delete anything, send a message or an email, spend money, change these settings: a card every time.
   This is his approval ruling of 18 December, drawn as its own section with no switch. An assistant is never offered calendar or
   spending at all, as today.
3. **A new account starts at Ask Me for everything.** His account keeps his level (typed adds and moves free; cancels, guesses, pasted
   words and what an assistant proposes ask). This is the owed per-user tier for `chat/capturePlan.ts` `savesRightAway` (10/10 item 08).
4. **The tier is raised where the question is asked.** The approval card carries "Don't Ask Again for This" for anything above the
   floor, so nobody has to find a settings page to stop a repeated question. It writes the same tier this page shows.
5. **Free means a receipt.** Anything done without asking is counted on the Power page, each with Undo, for seven days.
6. **Attention has three levels per kind: Buzz, Quiet, Off.** Quiet waits in Needs You. Quiet hours name what still breaks through
   (trouble only, by default). A catch-up is one alert with what waited, never one each. Arrival is the phone's own receipt (0092).
7. **Seeing is separate from doing.** What the AI may read is a switch per kind of thing. What each assistant sees is on its page
   (See Your Day, 0093). Private areas, workout notes, keys and passwords have no switch.
8. **Memory says where it came from.** Tap one to fix it or forget it; learning pauses without losing what it has.
9. **An assistant can read its own settings and nobody else's.** Its tiers, his quiet hours and how he likes to be told ride in what
   check-in hands it, so it stays inside them without asking him. It cannot read another assistant's.

## Defaults for a new account

Ask Me everywhere above the floor. Alerts off until the person turns them on (one tap, offered in onboarding and in Needs You). Quiet
hours 10:00 PM to 7:00 AM. Money and Health not read by the AI. A new assistant: Read, Talk and Ask free as today, Request at Ask Me,
See Your Day at Never.

## Already real, and what is new

Real today: the tiers per assistant; alerts on this phone with the test and the arrival count (waiting on Alfred for 0092 and the key
pair); See Your Day and What It Checks for You (land with 0093).

New, waiting on his yes: the front page and groups; per-user tiers for the app's own actions; Buzz, Quiet, Off per kind, quiet hours and
the catch-up; the read switches; "Don't Ask Again for This" on the card; the settings block an assistant reads at check-in.

## Where this came from

His ruling and tiers, first. Then what the large assistants and phone systems converged on: three states per tool, a set of actions that
always ask, raising the level from the prompt itself, a receipt with Undo for anything done unasked, four-ish notification levels with
quiet hours and digests, a memory page with pause, forget and provenance, and status under every settings title. Research notes with
sources are in the session record; items there marked unverified were not used as facts.

## Not decided here

F7's remaining details and D6 to D12 stay his. Whether "How It Talks" grows past tone and length. The exact words on every line: the
renders use sample data and the short-copy law governs the final strings.

## What was built (25 December 2026, by Duet)

Built: What HAiGEN May Do, When It Interrupts You, What It Sees and What It Remembers, on Settings' four groups as they stood. The front
page keeps You, The AI, App and Connected Things; an old name (AI Permissions, Notifications, What HAiGEN Learned) still finds its page in
the search.

- **A switch on What It Sees really stops the reading.** Off is refused on the phone before anything is gathered, and again at the server
  (`api/ai.ts`), so an old copy of the app cannot read past it. Every call to the AI names what it carries; `src/laws/aiReads.test.ts` holds that.
- What he types or attaches himself still goes. The page says so.
- The phone also tells the server which switches it built a call by. If he closed one on another phone that this one has not heard about, the
  call is refused and nothing is sent. Once anything is closed, what the AI said before that moment is not sent back with the conversation.
- Plan My Day still gives a closed thing its slot, as "Private Task" or "Busy", without its name.
- Everything is on for an account that already exists, so nothing changed for him by itself. A new account starts with Money and Health off.
- Keep Learning off keeps what it has and adds nothing. Forget Everything It Learned shows the list first, keeps what he turns on, and can be undone.
- The assistants' rows say what each one is really given today (his day, or not), from the server.

Different from the drawing, on purpose:

- "Email You Open" is "Your Email": the AI also sorts mail he has not opened, so the drawn name was not true.
- What Buzzes offers Buzz and Quiet, not Off. It needs `0099_owner_ping_kinds.sql`; until the server answers for it, the section is not drawn.
- Catch-Up is not built: nothing on the server can bundle alerts yet.
- What HAiGEN May Do lists only what the app can do itself today. A task it proposes still asks, unless he allowed plain inbox ones.
