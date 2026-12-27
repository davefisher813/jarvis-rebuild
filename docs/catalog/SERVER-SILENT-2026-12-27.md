# The night the server went silent, and the app that would not open (27 December 2026)

Alfred, signed in as Dave, 12:03 to 12:07 AM Eastern, two browsers: the first load was fine; The Room showed grey bars "for over 13
seconds and never loaded"; after a reload, "only the Loading HAiGEN splash, then a completely blank white page", up to thirty seconds;
the agent gateway answered 503 in the same minutes. Dave's order: fix it.

## What happened, from the server's own log

Times are UTC (Eastern is five hours behind). Read from the host's runtime log, production.

- Scattered `503 UNAVAILABLE` on `/api/agent` at 04:47, 04:58 and 05:00.
- From 05:02:43 to 05:13:36 the server did not answer in time. `/api/connections/status` (48), `/api/ai-usage` (18), `/api/google` (9),
  `/api/agent` and `/mcp` were stopped by the host at 25 seconds with no answer, and the gateway answered 503.
- Nothing after 05:13:36 as of 05:19. Every path answered in under half a second when asked again.
- It began on the deployment before the handover fix (9933897 went live at about 05:09) and ran across both. No server file changed
  between 0045ce7 and 9933897 (`git diff --stat 0045ce75 99338977 -- jarvis-app/api jarvis-app/src/substrate jarvis-core` is empty).
  A roll back would have changed nothing: the build before had the same two faults below.

**Why the server went silent is not known.** Every path that hung reads the database or the sign-in service first, and a path that
needs neither (a request with no sign-in, refused at the door) answered at once throughout, so it reads as the database not answering.
The database cannot be reached from a code seat. Its own log for 04:45 to 05:15 UTC is the place to look, and that is Alfred's.

What was ruled out here: the app wearing the server down by itself. A signed-in app left open on the conversation asked the stand-in
server for nothing in fifteen seconds (`askedAtRestIn15s: 0`, both themes).

## The two faults that turned ten slow minutes into a dead app (both were the app's, both old)

1. **The shell drew nothing until the server answered.** `AppShell`'s boot read the profile and the areas (both on the phone already),
   then asked the server for two account settings, appearance and feedback style, one after the other, fifteen seconds each. Nothing was
   drawn until both gave up. The splash lifts itself at ten seconds. So: splash, then a blank page, for thirty seconds and more.
2. **The Room's bars stood for as long as every read of the Hub took.** One read (the dependency check) was waited for before the
   others began: fifteen seconds, then fifteen more, and only then "Couldn't Reach HAiGEN" with Try Again. A read that came back with
   nothing in it threw, and the bars stood for good.

## The mend

- `shell/AppShell.tsx`: the two settings are asked together, waited for `SETTINGS_WAIT_MS` (1.5 s) and **taken whenever they land**; the
  whole boot has `BOOT_LIMIT_MS` (4 s), after which the shell opens on what the phone holds while the rest goes on behind it. Area names
  that arrive after the shell is up are told to the lines on it.
- `shared/useSlow.ts`: true once something has been waited on for longer than a person waits. It runs no work; the read it times goes on.
  Two laws flagged the first shape of this mend and both hold as written: the boot's opening lines stay after its guard (`shell/boot.test.ts`),
  and the Hub module holds no timer of its own (`laws/substrateBoundary.test.ts`, law 5), so the wait lives in the shared hook.
- `hub/HubFlow.tsx`: the Room's reads (its messages, its cards, who is here) start at once and wait for nothing else. Its own failure is
  its own, and past `ROOM_WAIT_MS` (6 s) it says "Couldn't Reach HAiGEN" with Try Again while the read goes on; an answer that lands
  late is still drawn. An overview with nothing in it is a failure with Try Again.

## Measured, the real app at 430 with a stand-in server that takes every request and answers none

`tools/speech/serverDown.mjs` (it exits 1 on a miss). A used phone, the server goes silent, he reloads.

| | Before (0045ce7, 9933897) | After |
|---|---|---|
| Something to type in after the reload | nothing at 30 s (`<div class="app-scroll"></div>`) | 2.0 s |
| The conversation the phone holds | not drawn | drawn |
| The Room says it cannot be reached | not in 25 s, four bars standing | 6.4 s after it is opened, Try Again, no bars |
| Try Again once the server is back | | the Room opens |

Tests: `shell/AppShell.serverSilent.test.tsx` (silent settings do not hold the shell; a boot that hangs on its first read opens inside the
limit; the account's look is still taken when it lands late), `hub/HubFlow.test.tsx` (the Room says so and Try Again mends it; an empty
overview is a failure).

## Not done, and not claimed

- The server's own stall is not found and not fixed. If it happens again the app opens and says so; it does not make the server answer.
- With the server silent the Room shows no messages: it keeps none on the phone between loads. Reading everything offline is on the
  list of 26 December (line 24) and is built there.
- The live build number is read at `/version.json` (not `/version`, not `/api/version`), and in the app on About HAiGEN.
- Proven in Chromium with a stand-in server. NOT on his iPhone, and nobody can make the real server go silent to try it.
