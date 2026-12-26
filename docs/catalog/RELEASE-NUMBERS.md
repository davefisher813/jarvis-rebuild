# The release numbers, measured on the live app

26 December 2026. Build `4bd115f` on jarvis-rebuild.vercel.app, the build that was live while these were read. Nothing here is from a test
copy. What could not be measured on the live app is listed as not measured, with what it needs.

## Opening the app

A phone-width browser (430) on the live site, 30 first visits with nothing saved and 30 returns. It is Chromium in a data centre, not his
iPhone and not his network. It stops at the sign-in page, because I cannot sign in as him. Thirty samples support no 95th.

| | First visit, middle | First visit, worst | Return, middle | Return, worst |
|---|---|---|---|---|
| The server's first answer | 288 ms | 452 ms | 36 ms | 74 ms |
| First thing on the screen | 544 ms | 748 ms | 180 ms | 224 ms |
| The page can be used | 606 ms | 1,274 ms | 252 ms | 365 ms |
| Downloaded | 1,096 KB | 1,116 KB | 11 KB | 11 KB |

No page error and nothing wider than the screen. One small fault: the signed-out page tries to write to the event log and is refused (401) on
nearly every visit. Nothing shows and nothing is lost.

## The server, from Vercel's own count

Production, from the moment this build went live (20:35 UTC on 25 December) to 01:47 UTC, about five hours.

| | Calls | Failed | Middle | 95th |
|---|---|---|---|---|
| Assistants' door (`/api/agent`) | 3,246 | 1 | 3.3 s | 20.1 s |
| Assistants' connector (`/mcp`) | 109 | 0 | 15 ms | too few |
| Connections status | 28 | 0 | 1.3 s | too few |
| Mail check | 10 | 0 | 8.9 s | too few |
| AI usage | 13 | 0 | 0.4 s | too few |
| Google | 12 | 0 | 0.3 s warm, 1.5 s cold | too few |
| Bookings, and booking busy times | 12 | **12** | | |

- **The assistants' door times are not how fast it answers.** Most calls are an assistant holding the line open, up to 20 seconds, for the next
  message. Vercel cannot tell those from the quick ones.
- **Bookings fail every time because booking is not set up on the live server** (its two Track 3 keys are absent). The app keeps asking.
- The mail check was turned away three times for asking too often (429). It retries later.

**The day before was not good.** Over 25 hours the assistants' door failed 3,033 of 14,689 calls, about one in five. Nearly all of it was
05:00 to 13:00 UTC on 25 December, when the server stalled. Since 17:00 UTC it has failed 3 of about 5,700.

## Against the release bar

| The bar | Live result |
|---|---|
| A key shows in under 50 ms (95th), 100 replies streaming, on an iPhone | **Not measured.** Needs his iPhone, signed in |
| A sent message shows in 100 ms (95th) | **Not measured.** Same. His phone times its own sends (`SEND-TRACE.md`), and they stay on it |
| A message reaches a waiting assistant in 1 s (95th), 200 deliveries | **Not met as a proof.** 10 live, middle 77 ms, worst 141 ms, on 22 December and an older wait. The wait has since moved to one look a second, so expect up to about a second. 200 needs 200 posts in his Room; I did not fill his Room with them |
| A message is on his open phone in 2 s (95th), 200 deliveries | **Not measured.** His phone keeps its own times (`hub/roomTiming.ts`) |
| A ping lands on his locked phone | **Failed the last time it was tried.** On 24 December, about 12:20 PM Eastern, with his alerts on, a real test ping did not reach his phone. No later one is on record as landing |
| 200 everyday lines read right 95%, no wrong write | **Not measured live** for lines the AI reads. The ones the app reads itself pass on every change, in a test copy |
| 50 finds, 45 right | **Not measured live.** Needs his records |

**So the release bar is not passed.** Opening and the server are measured and look healthy tonight. Every number about typing, sending, arriving
and understanding needs his phone or a separate test account on the live app. Nobody has made that account, and I did not make one.

## Running it again

Vercel: Observability, project jarvis-rebuild, production, function invocations by route. The page loads: a fresh Chromium context at 430 by
932, open the site, wait for "Continue with Email", read the browser's own navigation and paint times, open it again in the same context.
