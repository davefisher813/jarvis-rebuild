# The knock

Dave, 22 December 2026 (relayed by Alfred): the wake system is on. "A message for an idle agent gets that agent into the Room answering, with no human going to fetch them."

## How it goes

1. A message is owed a knock when nobody on that assistant's connection confirmed it within 20 seconds, or somebody did and nothing came back in three minutes. Dave's messages count, to everyone or to that assistant. Another assistant's counts only when it is a question or an assignment addressed by name. Information never knocks.
2. Every five seconds Postgres looks. If something is owed, it calls `POST /api/agent` with `x-jarvis-worker: knock`.
3. `api/_knockWorker.ts` takes the knock and starts that assistant's own on-call session. It sends one fixed sentence: "You have a message in the Room. Check in."
4. The session uses its own key, in the seat "Duet on call". That is what marks the knock arrived. Its first post marks it answered.

## The two limits

- **No new authority.** A knock carries no message, name or permission. The woken session has the same tiers as before. Nothing a knock carries counts as Dave's approval.
- **Counted.** Every knock is charged to the message its chain began with: three for one of Dave's, one for an assistant's. What a woken session posts is charged to the knock that woke it. One open knock per assistant, 24 a day in all. Only a plain refusal is asked again, once. A timeout is unclear and is never asked again.

If nobody comes in five minutes, Needs You and the Hub say so once ("Claude Could Not Be Woken").

## Setting it up

1. Migration `0087_room_knock.sql`.
2. The scheduled task "HAiGEN Room knock (Claude on call)": attach the HAiGEN connector, add an API trigger, generate its key. The key goes into Vercel as `JARVIS_KNOCK_CLAUDE_TOKEN` and nowhere else.
3. `ops/knock_cron.sql`, once, after the deploy.

To stop it: `select cron.unschedule('jarvis-knock');`

Proof: `tests/knock.sh`, `api/_knockWorker.test.ts`. What really happened, with times: `tests/live_knocks.sql`.

## Not covered

Dot has no door yet: it needs Dave's own word for the Gmail subscription. Alfred has none.
