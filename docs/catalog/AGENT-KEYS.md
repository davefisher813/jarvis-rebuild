# Minting the agents' keys

For Alfred, 19 December 2026. Read from the code at main (`api/agent.ts`, `substrate/gateway/handler.ts`, migrations 0044, 0045,
0047, 0074, 0078). The code seat cannot reach the JARVIS database, so it cannot list the live connections; step 1 is the query
that does.

## 1. Which connections exist, and which get a key

Run in the SQL Editor (read-only):

```sql
select id, display_name, provider_key, status, mode, owner_id, created_at
from agent_connection order by created_at;
```

- One key per assistant that will actually call in, one connection each. Never share a key between two assistants: the key is
  who the gateway thinks is calling, and every record carries that name.
- An assistant with no row: add it in the app, AI Hub, Add Assistant (it writes the "Added Assistant" receipt). It starts as
  Read Only and Manual.
- Set its Mode on its Hub page. Read Only can read and coordinate but not ask for a change (`request` needs Help Me or above).
- A `revoked` row cannot be keyed (the call answers `CONNECTION_REVOKED`); add a new one.

## 2. How a key is made

Since migration 0079 (20 December 2026) Dave makes it in the app: AI Hub, the assistant's page, Connect With a Key (AGENT-WIRING.md).
The route below is Alfred's, from the SQL Editor, and still works. The database keeps only its SHA-256 hash, so a key is shown once and can
never be read back.

- Form: the prefix `jarvis_agent_` and then at least 32 more characters. Anything else is refused before the database is asked.
- Make it on your own machine, never in the SQL Editor (the editor keeps a history):

```bash
T="jarvis_agent_$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=')"
```

```bash
printf %s "$T" | sha256sum
```

- The hash is the 64 lowercase hex characters `sha256sum` prints, of the WHOLE key, prefix included, with no newline (that is why
  it is `printf %s`, not `echo`).

## 3. The call

```sql
select agent_connection_verify(
  '<owner_id>'::uuid,                          -- p_owner: the owner_id from step 1
  '<connection_id>'::uuid,                     -- p_connection: the id from step 1
  '<64 hex characters>',                       -- p_token_hash: the hash from step 2, never the key
  array['read_context','propose']::text[],     -- p_capabilities
  null                                         -- p_remote_subject: optional label, may stay null
);
```

- Runs from the SQL Editor: it is server-only, and the editor's role counts as the server.
- Capabilities allowed: `read_context`, `propose`, `write_inert_draft`, `open_review_link`. Recommended: `read_context` and
  `propose` (shared context, and asking for a change, which still waits for Dave's card). `write_inert_draft` (an email draft
  that never sends) and `open_review_link` are not needed for the hub; leave them off unless Dave wants them.
- What it does: the connection becomes `connected`, transport `https`, with those capabilities, and the hash is stored.
  Running it again with a new hash replaces the key: the old one stops working at once (rotation).
- Returns `{"connection_id": "...", "status": "connected", "auth_epoch": 1}`, or `{"error": "NOT_FOUND"}` (wrong owner or id),
  or `{"error": "CONNECTION_REVOKED"}`.

## 4. How an assistant gets and keeps its key

- Hand the key over by a private, one-to-one route, once. Never in a chat thread, a doc, Drive, the repo or an email.
- The assistant keeps it in its own secret store (its environment's secret or credential setting), and sends it only to the
  gateway.
- Lost key: mint a new one (step 2 and 3 again). Done with an assistant: Revoke Access on its Hub page.

## 5. The first call (proof)

```bash
curl -s -X POST https://jarvis-rebuild.vercel.app/api/agent \
  -H "authorization: Bearer $T" -H "content-type: application/json" \
  -d '{"protocol_version":1,"method":"checkin","params":{}}'
```

- Right: JSON with `inbox` (its events), `room`, `questions_for_me`, `answers`, `handoffs_offered`, `requests_decided`, `work`, and its rhythm and next due time; Dave's Hub then shows it as checked in.
- `AUTH_REQUIRED` (401): the hash does not match the key (check the prefix and the newline).
- `AI_DISABLED` or `ADMIN_AI_DISABLED`: Dave's AI switch on the Hub is off.
- `UNAVAILABLE` (503): the gateway could not reach the database.
- `RATE_LIMITED` (429): 60 calls a minute per assistant; wait for `retry-after`.
- `POLICY_NEVER` (403): Dave set that action to Never for this assistant.

After the first call, an assistant that should hear Dave the moment he posts holds `room.wait` open in a loop (AGENT-GUIDE.md,
"The doorbell"). Same key, same gateway, no other setup.

Checked from the code seat, 19 December: a call to the live gateway with no key answers 401 `AUTH_REQUIRED`, not 503, so the
gateway has its database settings. That a real key resolves is proven only by the first call in step 5.
