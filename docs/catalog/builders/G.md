# Builder G: a guest moves their own booking, passkeys, and the coach desk

Three items from Dave's order of 28 December 2026 ("I want every single one of these items with builders"), worked in this order, each
finished and proven before the next: fine:81, fine:49, then coach and client sharing. Resumed on 2 January 2027 on top of main at
09801025. Main had changed nothing near these files.

His picks, as `docs/catalog/HAiGEN-build-ready-catalog.md` holds them:

- **fine:81** `Show policy then confirm and send receipt`, with his note "Reschedule and choice 1", ruled on 17 December (A2): "Build the
  pick as written (show policy, then confirm, then send receipt) and add a Reschedule option on that screen", and "The 'choice 1' part of
  the note is still unexplained. It is not built and does not block anything."
- **fine:49** `Passkey plus email fallback`.
- **M085 to M089**, the coach desk: M085 `Prescribing plus client history > Review > Send`, M086 `Resolve flagged rows > Review full plan >
  Save draft`, M087 `Edit actual beside plan > Keep original`, M088 `Open record > Amend > Sign new version`, M089 `Show sample coach view >
  Consent > Start`. With them fine:75 `Revoke future access and show receipt`, fine:95 `Show viewers on each record`, M081 `Choose entries >
  Preview > Confirm`.

## 1. Built

### fine:81. A guest moves their own booking

The link in a guest's confirmation email (`/book/<name>?cancel=<id>`) opened a page that could only cancel. It now opens on the booking
with the owner's policy said first, and two doors: Move It to Another Time, and Cancel It.

- **The policy is the owner's setting, never a rule in code**: how late a guest may move or cancel (Any Time, or 2, 12, 24, 48, 72 hours
  before) and how many times a guest may move one booking (No Limit, Twice, Once, Never). It is kept on the service in the booking
  database. One module says it to all three readers so they cannot disagree (`src/booking/guestPolicy.ts`): the public route decides
  with it, the guest's page says it before anything is tried, and the owner's Booking page says what it will mean. The owner's two
  lines are "Move or Cancel Until" and "Move a Booking", under "What a Guest Can Change".
- **A move is the same booking at a new hour**, never a cancel and a new one: one booking id, one calendar event. The new time is one of
  the server's own open times (the guest's current hour is treated as free while they look), it is taken in one statement, and a time
  somebody else took in that instant is said ("Someone just took that time, so pick another") with the fresh times under it. The old
  hour is free again the moment the move lands.
- **The receipt**: a new confirmation from the owner's own mailbox, naming the new time and the old one, with a calendar file under the
  same event id and a higher sequence, so a calendar replaces the event and does not add a second. The page says the mail is on its
  way only when it was really sent.
- **A door the policy has shut is not drawn**, and the page's one sentence says why and where to go ("reply to your confirmation
  email and it reaches a person"). Cancel still stands when only moving is off.
- **The owner's Schedule follows a move.** The event HAiGEN made from a booking is stamped with what the booking last said
  (`booking/importBookings.ts`). When the stamp and the booking disagree the guest moved it, and the same event is moved, with one
  notice ("A Booking Was Moved · Your Schedule Has the New Time"). An event the owner moved by hand is left alone.
- Files: `api/book.ts` (PATCH; GET `?cancel=<id>&times=1`; DELETE under the policy), `api/_bookMove.ts`, `api/_receipt.ts`,
  `api/bookings.ts`, `api/booking-link.ts`, `src/booking/guestPolicy.ts`, `PublicCancelPage.tsx`, `receipt.ts`, `importBookings.ts`,
  `bookedEvents.ts`, `BookingImportPump.tsx`, `link.ts`, `settings.ts`, `src/settings/BookingPage.tsx`. No new route file.

**A fault found on the way, and mended** (`public/sw.js`, v7). The app's worker answered every GET under `/api/` from its cache first
and refreshed in the background, so each such read was one answer behind. The walk caught it: a guest told a time was taken asked
for the open times again and was handed the previous list, the taken time still on it. The cache is keyed by address alone, so one
account's answer could also be the next account's first one on a shared phone. `/api/` now passes straight through to the network
and the old cache is purged by its rename. This is the one change here that reaches past the three items: it touches every page that
reads the app's own server. `shared/swVersionCheck.test.ts` holds it.

### fine:49. Passkeys, with email still the way in

Everything that can be built in the app and the repo is built. Nothing about a passkey is drawn until the sign-in server itself says
passkeys are switched on, so the live app is exactly as it was until the one setting in section 4 is made.

- `src/auth/passkeys.ts`: the doors (offered, sign in, list, add, remove) over the sign-in library's own passkey calls. The key never
  reaches this code. Whether passkeys are on is read from the server's own answer, never from a flag in the build.
- **Sign-in page** (`screens/SignIn.tsx`): "Sign In With a Passkey", only on a phone whose browser can hold one and only on the
  server's yes. A phone that has signed in by passkey leads with it as the one filled button; a new phone leads with email and the
  passkey stands under it. Email is always there. A refusal says what to do ("No Passkey Was Used · Try Again or Continue With Email").
- **Settings, You** (`settings/PasskeyRows.tsx`, with Change Password): each passkey as a line (the kind of device it was made on, when
  it was added, when it last signed in), Add a Passkey, and Remove behind one ask with Cancel first. A removed passkey cannot be put
  back, so the toast says the way back (Add a Passkey) and the page says email still works. A passkey made on another phone can be
  removed from here.
- `auth/supabaseClient.ts`: the library keeps its passkey calls behind `auth.experimental.passkey`; that switch is on. It makes no
  request by itself.

### Coach and client: only what the picks allow

The order asks for live sharing between a coach's account and a client's. The settled record says no to exactly that, so it was NOT
built into the app (section 4 has the conflict in full). What the picks do allow, and was missing, is built on the desk as it stands, a
file he sends himself (`gym/TrainingDesk.tsx`, `gym/coaching.ts`):

- **fine:95, who holds a record.** Each of his signed sessions says it on its first line: "Only on This Phone", or "Handed to Your Share
  Sheet for <coach> · <when>" or "File Made for <coach> · <when>", with the count when it left more than once. It is written down on
  the phone it left from, only after the share sheet took it or the file was made. It never says a file arrived or was opened: nothing
  knows that.
- **fine:75, the receipt.** Stop Sharing already stopped the next send. It now leaves a line that stays for as long as sharing is
  stopped: "1 Session Already Handed Over Stays With <coach> · Nothing New Is Sent", counted from that record. Stopping forgets
  nothing and takes nothing back, as his pick has it.

## 2. Migrations and ops files, in run order

| # | File | Where it runs | What it does | Until it is run |
|---|---|---|---|---|
| 1 | `jarvis-core/supabase/track3/0008_guest_move.sql` | The Track 3 (booking) project ONLY, after its 0003. Never the live project: it stops with "No bookings table here" there. | The policy's two columns on a service, a move count and moved time on a booking, and three functions only the server's own role may call: the refusal, the move (one statement, under the no-double-booking rule), the cancel under the policy. | The app moves a booking by the one guarded write it could always make, under "any time, no limit". The owner's two policy lines are not drawn, because nothing could keep them. Nothing lies. |

- Undo: `jarvis-core/supabase/track3/rollback/0008_guest_move_down.sql` (no booking is touched; the policy and the counts go).
- Proof: `jarvis-core/supabase/tests/guestmove.sh`, 43 checks on a throwaway Postgres: refuses the wrong database, safe to run twice, the
  move, every refusal, two guests racing for one hour, the undo and applying again after it.
- Ship the app first or the migration first: either order works.
- **0118, 0119 and 0120 are not used.** The one migration here is numbered in Track 3's own series (0001 to 0007 are applied there),
  because bookings do not live in the project `migrations/` is for.
- **Not in the list, on purpose:** `jarvis-core/supabase/parked/coach_share.sql` (section 4). It is not a migration and is not to be run.

Passkeys need no migration. They need a dashboard setting (section 4).

## 3. New environment variable names

None. The booking routes read what they already read, by name: `TRACK3_SUPABASE_URL`, `TRACK3_SUPABASE_SERVICE_ROLE_KEY`, and for the
mail from the owner's mailbox `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_TOKEN_KEY`.
Passkeys read `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, as sign-in already does.

## 4. Not built, or built and not switched on, with the concrete missing thing

**Passkeys are off until one console setting is made. It is not code and no code seat can make it.**
On the LIVE Supabase project's dashboard: Authentication, Passkeys.
1. Turn on "Enable Passkey authentication".
2. Relying Party Display Name: the name people see in the phone's own sheet (HAiGEN).
3. Relying Party ID: the bare host the app is served from, as it is in the address bar, with no `https://` and no path. The dashboard
   pre-fills it from the project's Site URL. It is not written here: it is read from that page, not guessed. Changing it later makes
   every existing passkey useless, so it is set once.
4. Relying Party Origins: the app's full `https://` origin (and any other origin the app is really served from), comma separated.
5. Check: a POST to `/auth/v1/passkeys/authentication/options` on that project answers 200 with a `challenge_id`. From then on the
   sign-in page and the You page draw their passkey lines by themselves; no deploy is needed after the app with this build is live.
Not known from a code seat, and not claimed: whether that page is offered on the project's plan, and what the live server answers today.
The app treats any answer but a clear yes as "not offered".

**A passkey in the native iPhone app** is not built: it needs an Associated Domains entitlement in the native build and the site's
`apple-app-site-association` file naming the app's id. `phoneCan()` is false in the native shell, so nothing is offered there.

**Coach and client LIVE sharing is not in the app. The conflict:**
- `CLAUDE.md`, "Real work": "The coach desk is a file he sends himself (his picks M085 to M089). Stop Sharing stops the next send; never
  promise to pull back a file already sent. No account sync."
- `TEN-OF-TEN.md`, item 24: "His desk (picks M085 to M089) is a file he sends himself, by consent given first: 'Nothing is sent until you
  share a signed session yourself.' That stands. Revocation is therefore stopping the next send, and a file already sent is a copy the
  coach holds."
- Live sharing joins an athlete's account to a coach's on the server, keeps the athlete's shared training there for the coach to read
  at any time, and ends the coach's access when sharing stops. Each of the three is what those lines rule out.
- A server side for it was written before the conflict was put to this seat, and proven on a throwaway Postgres (70 checks): an
  invitation by a one-use code, a read-only coach under row security, no workout note ever accepted, a stop that ends access in one
  statement, and suggestions that wait for the athlete. It is **parked** at `jarvis-core/supabase/parked/` (`coach_share.sql`, its
  undo, its proof), out of `migrations/`, with no number, and its head says why and that it is not to be run. No screen, route or
  code reads it. If Dave says yes to account sync in his own words, it gets the next free number and its screens; until then it is a
  drawing. **This is his call and is listed for him, not made.**

**"Choice 1"** in his fine:81 note is still unexplained and is not built, as ruled on 17 December.

**A guest cannot change the service or its length** from the link, only the time. A different meeting is a new booking.

**The owner is not pinged when a guest moves a booking.** The owner's mailbox holds the sent confirmation, and the Schedule follows on
the next open with one notice. A ping with the app shut needs the booking project to reach the live project's ping ledger, and the
public route is kept from the live project on purpose.

## 5. Readings I made

1. **Where the booking migration goes.** Bookings live in the Track 3 project, so the file is `track3/0008`, not `migrations/0118`.
2. **Without 0008 the move still works**, under "any time, no limit", because that is what a guest could already do by cancelling and
   booking again. The owner's policy lines are drawn only when the server says it can keep them (`link.policy`), so they appear after
   the link is first published on a database that has 0008.
3. **The policy's choices** (the six notices, the four move counts) are mine. The database takes any notice to 30 days and any count
   to 20.
4. **A booking whose start has passed** can be neither moved nor cancelled from the link.
5. **An owner's hand edit wins over a guest's earlier time, not over a later move.** An event made before this build has no stamp: it is
   stamped the first time it is seen at the booking's own time, and left alone if the owner had already moved it. So a guest's move of
   such a booking is followed only after that first stamping.
6. **Which button leads on the sign-in page.** Passkey first only on a phone that has used one; otherwise email first. A person with
   no passkey who taps it first meets the phone's own empty sheet. The phone remembers two facts, neither about a person:
   `haigen.passkey.here.v1` (a passkey was used here) and `haigen.passkey.server.v1` (the server has said yes to this phone).
7. **The server is asked once per load of the sign-in page** whether passkeys are on, by asking for a sign-in challenge and using
   nothing in it. Only on a phone that can hold a passkey.
8. **"Passkeys Could Not Be Read" is drawn only on a server that has said yes to this phone before.** On any other, a refusal the code
   does not recognise is "not offered". A line about passkeys is never drawn on a guess.
9. **A passkey is named after the kind of device** ("iPhone", "Mac"), read from the browser, never after a person.
10. **A "viewer" of a record, in the file way, is the person a file of it was made for.** The app cannot know a file arrived, so it
    says what the phone did. A record of a hand-over is kept for his own signed sessions going to his coach, not for a coach's plan
    going to a client.
12. **Removing a passkey has no Undo, on purpose.** It is a key revoked at the sign-in server. Holding the server call back behind an
    Undo (as the Room does for a delete) would mean a passkey he was told is gone could still open the account if the app closed
    inside the window. So it asks once, Cancel first, is done the moment he confirms, and the toast names the way back. If he wants
    an Undo there all the same, it is one change in `settings/PasskeyRows.tsx`.
11. **The guest's sentences live on the guest's page** (`PublicCancelPage.tsx`), which the casing law already names as prose to somebody
    else; the owner's lines are Title Case.

### Shared files touched, all small and additive

- `public/sw.js`: `/api/` passes through; stable cache renamed to `jarvis-shell-v7` (above).
- `src/auth/supabaseClient.ts`: one option, `auth: { experimental: { passkey: true } }`.
- `src/settings/AccountPage.tsx`: one line mounting `PasskeyRows`. `src/screens/SignIn.tsx`: the passkey button.
- `api/book.ts`, `api/bookings.ts`, `api/booking-link.ts`, `api/_receipt.ts`: branches of existing routes.
- Nothing under `src/chat` or `src/box`. No timer in `src/hub` or `src/email`. No package was added or changed.

### Pins I moved, and why

- `laws/laws.test.ts`, one filled button a screen: `booking/PublicCancelPage.tsx` joins the roster of exclusive screens, with its reason
  (each phase is an early return with one filled button; Cancel is filled only where Move is not drawn).
- `laws/savedLaw.test.ts`: "Passkey Added" is rostered under the toasts that fire on the server's own answer.
- `laws/undoLaw.test.ts`: "Passkey Removed" is rostered as a removal with no Undo, with its reason (reading 12).
- `shared/swVersionCheck.test.ts`: the cache name pin moves from v6 to v7 with the worker, and a test for `/api/` is added.
- `booking/receipt.test.ts`: the confirmation's words now say "Move or cancel it here".
No law was edited to let a change through that it was right to stop. The casing laws stopped "1 hour" in the owner's lines and those
lines were fixed.

### Lines for CLAUDE.md, if the lead wants them (this seat does not edit it)

- A guest moves their own booking from their link (fine:81): the policy is the owner's setting on the service (`booking/guestPolicy.ts`,
  one module for the route, the guest's page and the owner's page); a move is the same booking and the same calendar event. Track 3
  0008 is NOT applied; without it a move works under "any time, no limit" and the owner's policy lines are not drawn.
- The worker never answers `/api/` from a cache (`public/sw.js` v7).
- Passkeys (fine:49) are drawn only on the sign-in server's own yes (`auth/passkeys.ts`). The dashboard setting is NOT made; do not
  report passkeys as in his hands until it is and one has signed in on his phone.
- Live coach sharing is parked, not built: `jarvis-core/supabase/parked/`. Do not number or run it without his word.

## 6. Checks run, and what is not proven

| Check | Result |
|---|---|
| `npx tsc --noEmit -p .` | clean |
| `node tools/catalog-gate.mjs` | passes |
| The suites the three items touch (`src/booking`, `src/auth`, `src/settings`, `screens/SignIn`, `gym/TrainingDesk`, `gym/coaching`, the booking routes, the worker's tests) | 68 files, 942 tests, all pass |
| The laws named in the order (`shortCopy`, `laws`, `sheetCloses`, `signedLook`, `settledLaws`, `substrateBoundary`) and thirteen more (`swipeAway`, `sheetFields`, `apiFunctionBudget`, `waitingLook`, `emptyState`, `savedLaw`, `sourceLaw`, `appName`, `alertLine`, `workoutNotes`, `secondTier`, `strongHeads`, `firstPaint`) | 19 files, 479 tests, all pass |
| The whole `src/laws` folder, with Chromium | 86 files, 1290 tests. The full run passed 1289; the one that failed was the undo law asking for a reason on the passkey removal. The reason was rostered and that file run again: passes. |
| `jarvis-core/supabase/tests/guestmove.sh` | PASS 43 of 43 |
| `jarvis-core/supabase/parked/coachshare.sh` (the parked drawing) | PASS 70 of 70 |
| The walk, `tools/speech/buildersG.mjs`, at 430 in light and in dark | 56 of 56 each |

The walk is the real built app in Chromium at 430 with stand-in servers. It covers: the guest's page in four states (can move, too late,
moving off, a server that sends no policy), a time taken at the moment it is asked for, the move, the way back; passkeys off (no line
anywhere) and on (a real key made in Chromium's own virtual authenticator, the sign-in page leading with it, a sign-in, a remove); the
desk's hand-over record and stop receipt.

**Not proven, and not to be claimed:**
- Nothing here has been on his iPhone, on the live site, or against the live database or the real Track 3 project.
- No real mail was sent: the moved confirmation is proven as words and as a calendar file, and its send by a stand-in.
- No real passkey was made. The stand-in sign-in server checks only that the key that signs in is the one that was added; it checks
  no signature. Safari's own passkey sheet, iCloud Keychain and a real Supabase passkey answer are untried. The library marks its
  passkey calls experimental.
- 0008 has never run on a real project. Two guests racing is proven on local Postgres, not under real load.
- The worker's change is proven in Chromium and in its unit test, not on an installed Home Screen app.
