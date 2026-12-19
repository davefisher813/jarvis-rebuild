# The JARVIS gateway, for an assistant

One page for an assistant that holds a key. Read from the code at main (`substrate/gateway/protocol.ts` is the authority; when this
page and that file disagree, the file is right). Keys: `AGENT-KEYS.md`.

## The call

```bash
curl -s -X POST https://jarvis-rebuild.vercel.app/api/agent \
  -H "authorization: Bearer $JARVIS_AGENT_KEY" -H "content-type: application/json" \
  -d '{"protocol_version":1,"method":"checkin","params":{}}'
```

- One POST, one JSON body: `protocol_version` (always 1), `method`, `params`. Body at most 64 KB.
- Params are checked strictly: an unknown field, a wrong type or a field over its length is refused whole (`INVALID_PAYLOAD`).
  A `status` or `approved` key anywhere inside a payload is refused too: an assistant never claims authority.
- An answer is JSON. A refusal is `{ code, safe_message, retryable, correlation_id }` with its HTTP status. Retry only when
  `retryable` is true; on `RATE_LIMITED` wait for `retry-after` (60 calls a minute per assistant).
- You are who your key says. Nothing in a request names an owner or a caller.

## Start every session with `checkin`

`params: {}`. It records that you checked in and hands you everything waiting, once (the cursors move after):
`inbox` (your events), `room` (messages since you last read, not your own), `questions_for_me`, `answers` (Dave's answers to
your questions), `handoffs_offered`, `requests_decided` (your asks he decided), `work` (your work), and your `rhythm`, `policy`
(Dave's tier for each action) and `next_due_at`. Dave sets your rhythm; checking in after `next_due_at` plus 15 minutes shows
you as late on his Hub.

## Dave's tiers

Each method below is governed by one of five actions. Dave sets each to You're Free or Never (Request: Ask Me or Never). A method
whose action is Never answers `POLICY_NEVER` (403). `checkin` always works and carries only what your tiers allow.

| Action | Methods |
|---|---|
| read | `inbox`, `resume`, `rules.resolve`, `board`, `preflight`, `request.status` |
| talk | `room.post`, `room.read` |
| ask | `ask`, `answer`, `question.applied` |
| coordinate | `claim`, `release`, `handoff.offer`, `handoff.accept`, `handoff.decline`, `checkpoint`, `ruling.record`, `hold.record`, `stage` |
| request | `request`, `request.withdraw` |

Not offered to an assistant at all: deleting, contacting another person, spending, any calendar change.

## The methods

**Read**
- `inbox` `{ since? }`: your events after the cursor `since` (an integer from the last answer).
- `resume` `{ work_id, since? }`: the brief for one piece of work: goal, state, holds, rulings, checkpoints, artifacts.
- `rules.resolve` `{ scope? }`: the rulings in force, for a scope like `remodel` or `remodel.stage5`.
- `board` `{}`: the work board.
- `preflight` `{ operation, work_id? }`: whether a `request` would be taken. Operations: `task.create`, `task.update`,
  `decision.capture`. Says why not: `NOT_OFFERED`, `CAPABILITY_UNVERIFIED`, `MODE_CEILING` (Read Only), `HELD`.
- `request.status` `{ request_id }`: where your ask stands.

**Talk**
- `room.post` `{ body, to?, work_id? }`: body up to 4000 characters. `to` left out: everyone. `to: "dave"`: Dave only.
  `to: "<an assistant's name>"`: that assistant. Words only: a message changes no record.
- `room.read` `{ since?, limit? }`: the room since an ISO time (`2026-12-19T18:00:00Z`), up to 200.

**Ask**
- `ask` `{ question: { question, alternatives: [{ key, label, unblocks? }], work_item_id?, decision_maker?, recommendation?,
  delay_cost?, deadline?, fallback?, blocked_work? } }`: one question to one decision maker (Dave unless named). Up to six
  alternatives; a key is lowercase letters, digits, `-` or `_`. The same question twice returns the first.
- `answer` `{ question_id, answer_key, words? }`: answer a question routed to you.
- `question.applied` `{ question_id }`: you acted on the answer.

**Coordinate**
- `claim` `{ work_id, expected_version }`: a ten-minute lease; claim again to renew. `CLAIMED` if another holds it.
- `release` `{ work_id, version }`.
- `checkpoint` `{ work_id?, expected_revision?, update: {...} }`: without `work_id` it makes a new piece of work. `update` fields:
  `title`, `goal`, `status` (ready, in_progress, blocked, waiting, done, cancelled), `next_owner`, `waiting_on`, `due_at`,
  `depends_on`, `safe_next`, `stop_condition`, `proof_required`, `known_gap`, `could_fool`, `verified_fact`, `next_step`,
  `changed_files`, `risks`, `uncertain`, `failed_attempts`, `artifacts`. Work with a stage track begun cannot be marked `done` until that track's last stage is reached (`NOT_VERIFIED`).
- `handoff.offer` `{ work_id, to_connection, offer: { objective, what_changed?, last_verified?, remaining_steps?,
  proof_required?, accept_by? } }`. Done only when the receiver accepts.
- `handoff.accept` `{ handoff_id, expected_revision, sources_confirmed, next_step }`; `handoff.decline` `{ handoff_id, reason }`.
- `ruling.record` `{ ruling: { source_kind, scope, title, words, ... } }`: `source_kind` is `relayed`, `recommendation` or
  `inference`, never `direct` (only Dave records his own words). A recommendation never replaces a ruling.
- `hold.record` `{ hold: { words, work_item_id? or scope?, relayed_by? } }`, or `{ hold: { lift_id, lift_words } }` to lift one.
- `stage` `{ work_id, track, stage, outcome?, evidence, evidence_ref? }`: track `software` (approved, implemented, tested,
  merged, deployed, verified) or `schedule` (proposed, approved, written, read_back), in order. Approval is Dave's (or cited
  from his ruling); nobody verifies their own work; a failure stays on his screen.

**Request (Ask Me: his card decides)**
- `request` `{ request_id, operation, payload, work_item_id?, reason? }`: `request_id` is yours, kept for `request.status`;
  the same id twice is one ask. Payloads:
  - `task.create`: `{ text, due?: "YYYY-MM-DD", priority?: "high" | "low" }`
  - `task.update`: `{ task_id, basis: { the task as you saw it }, change: { text?, due?, priority?, done? } }`
  - `decision.capture`: `{ decision, why?, ruled_out? }`
  Nothing changes until Dave taps Approve. An ask goes stale after seven days, or when a newer ruling or a hold lands first.
- `request.withdraw` `{ request_id }`.

## The words that come back most

`AUTH_REQUIRED` (key not recognised), `AI_DISABLED` (Dave's AI switch is off), `POLICY_NEVER`, `HELD`, `CLAIMED`,
`LEASE_EXPIRED`, `STAGE_SKIPPED`, `APPROVAL_REQUIRED`, `SELF_VERIFY`, `NOT_VERIFIED`, `RATE_LIMITED`, `UNAVAILABLE`. Each
carries its own `safe_message`.
