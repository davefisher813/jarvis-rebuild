# The connector door (MCP), 21 December 2026

Dave's order through Alfred: "the key-paste route for wiring agents into HAiGEN is dead." Duet refused a key pasted in chat, correctly,
and every agent will. So HAiGEN now speaks MCP, the protocol Claude's and ChatGPT's connector settings speak. Dave adds one address in
the platform's own settings, signs in to HAiGEN once, picks the assistant, and the key lives in that platform's own credential store.
He never sees, copies or pastes it.

## The address

`https://jarvis-rebuild.vercel.app/mcp`

## What was built

- `src/substrate/gateway/mcp.ts`: MCP over Streamable HTTP (JSON answers, no stream): `initialize`, `ping`, `tools/list`,
  `tools/call`. Every gateway method is a tool (31: `checkin`, `room_post`, `room_read`, `room_wait`, `inbox`, `request`, and the rest),
  less `connection.revoke` (Dave's, from the app) and `record.push` (an app feed). Each tool's input schema is generated from the
  gateway's own `PARAM_SCHEMAS`, so it can never drift from what the gateway accepts.
- **No new authority.** Every `tools/call` is one call to `handleAgentRequest` with the same bearer: the same token lookup by hash, the
  same rate bucket, the same strict params and authority check, the same ceiling, and Dave's tiers (Never refused before any function
  runs; talk governs the Room). A key that is unknown, replaced or revoked answers HTTP 401, so the platform signs in again.
- `src/substrate/gateway/oauth.ts`: OAuth 2.1 with PKCE (S256) and dynamic client registration, stateless.
  - Register: the client id is the client's redirect addresses, signed (HMAC). Only Claude (`claude.ai`, `claude.com`), ChatGPT
    (`chatgpt.com`, `chat.openai.com`) and a loopback address are accepted.
  - Consent: `/connect`, in the app (`src/connect/ConnectAssistant.tsx`), signed in as Dave. He picks the assistant (or a new one,
    named for the platform). His device makes the key exactly as the Hub's Connect With a Key does (`hub/agentKey.ts`) and sets only
    its hash through the key door (0079). The key goes to `/oauth/code` once.
  - Code: the key sealed with AES-GCM, bound to the client, its redirect address and the PKCE challenge, five minutes.
  - Token: opened only with the PKCE verifier; the access token is the assistant's key. Since 31 December 2026 the answer
    also carries a refresh token and a lifetime, and the refresh grant hands the same key back (see "The missing refresh
    token" below). Before that there was no refresh token, and ChatGPT hid the connection's tools for it.
  - The secret is derived from the service role key with HMAC: no new environment variable.
- `api/agent.ts`: the door is branches of the existing route (the function budget allows no new file). `vercel.json` rewrites `/mcp`,
  `/oauth/register`, `/oauth/token`, `/oauth/code`, `/oauth/describe` and the two `/.well-known` documents to it with `?door=`. With no
  door, the route is the agent gateway exactly as before; Alfred's CLI is untouched.
- Logs: the door's name and the status only. Never a body, a key, a code or a verifier.

## Proof

- `src/substrate/gateway/mcp.test.ts` (19): the tools are the gateway's methods; a tool call makes exactly the same database calls as
  the old door; Never holds; strict params hold; the whole sign-in round trip; forged return addresses, wrong verifiers, expired codes,
  other clients and wrong secrets refused.
- `src/connect/ConnectAssistant.test.tsx` (6): the page keys by hash only, hands the key over once, never draws it; Not Now makes no key.
- `jarvis-core/supabase/tests/mcpdoor.sh`, real Postgres with every migration through 0079 and a TEST key: the platform's sign-in hands
  back the key; MCP initialize; a checkin and a Room post through the MCP door; the post is a real row by that assistant; talk set to
  Never refuses the post with no row; a key that is not his answers 401. 14 of 14.

## Dave's steps

### Claude

1. On claude.ai (Safari is fine): Settings, Connectors.
2. Add Custom Connector. Name: HAiGEN. URL: `https://jarvis-rebuild.vercel.app/mcp`. Add.
3. Tap Connect. HAiGEN opens. Sign in if it asks.
4. Tap Duet. Tap Allow. You're back in Claude, connected.
5. In a chat, turn HAiGEN on from the tools menu.

### ChatGPT

1. On chatgpt.com: Settings, Apps and Connectors, Advanced. Turn on Developer Mode.
2. Back in Apps and Connectors: Create. Name: HAiGEN. URL: `https://jarvis-rebuild.vercel.app/mcp`. Authentication: OAuth. Tick
   that you trust it. Create.
3. HAiGEN opens. Sign in if it asks. Tap Dot. Tap Allow.
4. In a chat, pick HAiGEN from the + menu.

## The ChatGPT shape (30 December 2026)

ChatGPT connected to this door by OAuth, appeared in the chat, and still exposed zero tools: its Refresh failed five
times while Claude, on the same door, worked. Two defects, both in what the door says about itself, neither in the
gateway behind it:

- Every tool now carries a `title` and truthful `annotations` (`readOnlyHint`, `destructiveHint`, `openWorldHint`) —
  the two per-tool fields OpenAI's MCP build guide names for every tool. The read-only set is read off each method's
  own dispatch in `handler.ts`: no tool deletes Dave's records (a change to his things is a `request` he approves),
  so none is destructive, and every tool works inside HAiGEN alone, so none is open-world. The hints grant nothing;
  the gateway's authority check is unchanged.
- `initialize` answers its capabilities in the shape of the revision negotiated. The events extension exists only in
  2025-11-25; naming it to a client that negotiated an older revision (ChatGPT negotiates 2025-06-18 or older) hands
  it a capabilities object its own revision does not define. Older clients are told tools only; the newest keeps the
  extension, so Claude's events read is untouched.

The guard is in `src/substrate/gateway/mcp.test.ts`, "the ChatGPT shape of the door (guard, 30 December 2026)": both
cases fail on the pre-fix code and run in the normal suite, so the scan cannot silently go back to a shape ChatGPT
refuses. Dave's rulings of the same night hold over this door: the fix is permanent or it is not a fix, a connection
once made is forever (nothing here touches a key, a token or a connection row, so Claude's, Dot's and the new
ChatGPT connection all stand), and discovery answers at once, in one response, with no stream to wait on.

One thing that was NOT a defect: the consent page offered only "A New Assistant, ChatGPT" and no Dot. The page lists
the signed-in account's own assistants (`ConnectAssistant.tsx` reads `agentHub` and offers every one not revoked);
that browser session was signed in to HAiGEN as the test account, which has no assistants, so there was nothing else
to offer. Signed in as Dave, Dot is on the list. A consequence worth knowing: that OAuth connection was made to the
test account, not Dave's — reconnecting it signed in as Dave is a Dave-side step, not a code fix.

## The missing refresh token (31 December 2026)

Round 1 landed and ChatGPT's Refresh still failed — three more times on the live build (05:23 UTC in two cloud browsers,
05:29 UTC on Dave's phone), "Couldn't update the app. Try again.", no tools ever. So the hunt moved to what round 1 never
exercised: the real HTTP door with ChatGPT's own stored token, and the token's life after the first exchange.

What was ruled out, over HTTPS against the live build, with a known-good key: the discovery documents (both correct), the
401 and its sign-in pointer, initialize (200, tools capability only), the initialized notification (202), tools/list
(200, 41 tools), and every tool schema in that list. The door's MCP half was healthy end to end. What was NOT healthy was
the sign-in's other half: the token answer was `{access_token, token_type, scope}` — no refresh token, no lifetime — the
metadata offered only the authorization_code grant, and a live POST of `grant_type=refresh_token` answered 400
`unsupported_grant_type`, "Only authorization_code."

That is the defect. ChatGPT hides an OAuth connection's tools when the provider issues no refresh token: OpenAI's help
centre tells builders to confirm their provider "is configured to issue refresh tokens" to maintain connectivity, and
builders report the tools "immediately hidden... even before the token expiry", the same server working in Claude — which
is exactly this door's history: the connection completed on 30 December, the very first callback already said "We
couldn't confirm the connection", and no tool ever appeared, in Read Only or Help Me mode, before or after round 1.

The fix, in `oauth.ts`, stateless like the rest of the door:

- A refresh token is the key sealed a second time, under its own key label and an `hgr_` prefix, bound to the client it
  was issued to, good for ninety days. A code cannot be spent as one, nor one as a code.
- The code exchange now answers `expires_in` (a day; the key itself does not age) and a refresh token. The refresh grant
  unseals, checks the client and any presented secret, checks the key is still connected through the same token lookup
  the gateway uses, and answers the SAME access token with a fresh refresh token. Replacing or revoking a key in the app
  therefore still ends every token minted for it; no existing connection's key or token changes, so Claude's and Dot's
  connections are untouched, and Claude's flow gains two fields it ignores.
- The metadata offers the refresh grant and the `offline_access` scope, in both discovery documents and registration.

The guard is in `src/substrate/gateway/mcp.test.ts`, "the refresh token (ChatGPT guard, 31 December 2026)": the
documents offer the grant and the scope; the exchange answers a refresh token and the refresh grant chains the same key;
another client's, a forged, an expired, or a dead key's refresh token is refused. All three fail on the pre-fix code.

One consequence, stated plainly: the ChatGPT connection made on 30 December holds no refresh token and cannot be handed
one after the fact. Once this lands, that one connection needs a single reconnect in ChatGPT to be issued one — the
repair of a connection that never worked, not a breakage of one that did. Signing that reconnect in as Dave (not the
test account) also puts it on the right account, where Dot can be picked.

## Rounds 3 and 4: the server proven healthy, and the one fallback (31 December 2026)

Round 2 landed (bfb52658, live) and the proof still failed: plugin deleted and re-added fresh, signed in as Dave,
Dot picked, "Connected on Dec 31, 2026 / Dave's HAiGEN account (Primary)", and Refresh still failed, zero tools.
The Dec-30 caching theory died with that re-add. Two audit rounds followed. Round 3 probed production end to end
and found no server-side defect: discovery documents correct, a forged refresh token refused, initialize and
tools/list (41 tools) and tools/call all 200 with a genuine key at every protocol revision. Round 4 went further:
a genuine simulated ChatGPT flow from the terminal (dynamic registration, PKCE code exchange with the resource
parameter, token exchange, refresh in three variants, initialize, tools/list) succeeded under all three client
auth methods, and a full audit of the 41 tool names and schemas against OpenAI's published connector rules passed.
One place the door takes a spec fallback instead of the primary path: the authorization server metadata does not
advertise `authorization_response_iss_parameter_supported`, and the code answer carries no `iss`, so ChatGPT must
use its per-connector callback instead of the stable one (RFC 9207). Registration accepts both, and the simulated
flow over the stable redirect succeeded, so this is not a proven defect. It exists as its own one-variable
experiment on branch `fix-mcp-tools-5-iss-2026-12-31` (round 5). It is NOT part of the round 6 fix below: Alfred
lands them one at a time so each readout stays clean.

## Round 6: the log evidence, the session id and the SSE framing (31 December 2026)

What changed the picture was the door's own request log. The Vercel runtime logs for jarvis-rebuild, read on
31 December 2026 at about 1:15 AM EST, timed against a live Refresh click:

- On "Refresh tools", ChatGPT (user-agent `openai-mcp/1.0.0`) sent exactly ONE request: POST /mcp at
  01:15:37.41 EST, answered 200 in 40ms, request id `2hgtz-1798697587387-5a4be5f7c31a`. ChatGPT's screen then
  showed "Couldn't update the app. Try again". NO follow-up request arrived: no second POST, no tools/list as a
  separate call, no /oauth/token (no refresh attempt).
- The earlier full reconnect (about 01:00 AM EST) shows the same pattern: register 201, code 200, token 200,
  then /mcp 200s, and tools never loaded.

So ChatGPT reaches the door and gets a 200, then rejects or cannot use what comes back, at the /mcp protocol
step itself. Rounds 3 and 4 had already proven the payloads spec-legal for generic clients. The two classic ways
OpenAI's MCP client differs from a generic client: it expects the initialize response to carry an
`Mcp-Session-Id` header and will not proceed without one, and it expects POST responses framed as SSE
(text/event-stream) when it sends `Accept: application/json, text/event-stream`, and cannot consume a plain JSON
body in that mode. Before this fix the door did neither: initialize and tools/list answered 200 with
Content-Type application/json and the CORS headers only (the name `mcp-session-id` appeared in the CORS
allow/expose lists, but the header itself was never set), the body was the plain JSON-RPC object (an array for a
batch), and the Accept header was never even read. One more finding from the same read: the door's log line
(`api/agent.ts`) records the door's name and the status only; the JSON-RPC method is not logged per hit, which
is why the logs show a 200 and nothing about which call it answered. This fix does not change the logging.

The fix, in `src/substrate/gateway/mcp.ts`, with one line in `api/agent.ts` passing the request's Accept header
through, both halves Claude-neutral:

- A successful initialize answer now carries an `Mcp-Session-Id` header with an opaque random id. It is a
  label, not state and not a credential: the door stays stateless, later requests are accepted with or without
  the header, and the bearer key remains the only thing that is ever checked. No key, token or connection row
  changes, so Claude's and Dot's connections stand exactly as Dave's rulings require.
- When the request's Accept includes text/event-stream, the POST's answers are framed as SSE, per the
  streamable HTTP transport: Content-Type text/event-stream, and each JSON-RPC answer delivered as one
  `event: message` / `data:` frame whose data is the very object the JSON path would have sent. Nothing is held
  open; the frames are the whole response. When the client accepts only application/json, the answer is the
  plain JSON response, unchanged in shape: Claude's connector sees exactly what it saw before.

The guard is in `src/substrate/gateway/mcp.test.ts`, "the session id and the SSE framing (ChatGPT guard,
31 December 2026)": initialize returns a session id header and no other answer mints one; an SSE-accepting
initialize and tools/list get SSE-framed 200s whose data frames parse to the same JSON-RPC results as the JSON
path; a batch frames one event per answer; a JSON-only client gets the unchanged JSON response; requests with
no session header still work after initialize. The three new-behavior tests fail on the pre-fix code (proven by
stashing the fix); the two pinning tests pass both ways, which is what makes the change Claude-neutral rather
than merely Claude-untested.

The readout, unchanged from before: Dave hears the connector is fixed only when Tyrion's tools actually load
through it, a check-in and a Room post landing through the connector. Anything less is another hypothesis.

## Round 7: observability only — one log line per message (31 December 2026)

Round 6 landed on main as `12f62563` and is live. The terminal probe against production is perfect: initialize
answers 200 in SSE with an `Mcp-Session-Id`, notifications/initialized answers 202, tools/list answers 200 in
SSE carrying all 41 tools. And ChatGPT still fails. The Vercel runtime logs, read against two live Refresh
clicks on 31 December 2026, show the same shape as round 6's evidence, against the NEW responses:

- Refresh click one: POST /mcp at 01:33:05.442 EST, answered 200 in 1.8s, request id
  `5ngfl-1798698785442-ce7406ae3a1b`. No follow-up request of any kind.
- Refresh click two: POST /mcp at 01:33:13.642 EST, answered 200 in 56ms, request id
  `dhr74-1798698793642-7da89c0cd470`. No follow-up request of any kind.

So the session id and the SSE framing were not the missing piece either — or not the only one. What the logs
still could not say is the thing now needed most: WHICH JSON-RPC method that single POST carried, which
connection its bearer resolved to, and whether the 200's payload was a result or a JSON-RPC error. The route
logged only the door's name and the HTTP status, and an HTTP 200 from this door can carry either a result or an
error object. That blind spot is what round 7 removes. It changes no behavior.

The change, in `src/substrate/gateway/mcp.ts` with one block in `api/agent.ts`:

- One structured line per JSON-RPC message handled, in the route's own style so Vercel log search finds it:
  `[mcp] method=tools/list conn=<uuid> outcome=result tools=41 framing=sse`. A line carries the method name
  (`unknown` when the body cannot be parsed as a message), the outcome — result, error (with the JSON-RPC code
  and message), notification, unauthorized, or stream — the framing the answer went back in, and, where they
  apply: for initialize, the protocol revision asked for, the client's name, and whether a session id was
  issued; for tools/list, the number of tools returned; for tools/call, the tool's name and the gateway's own
  status, so a gateway refusal inside a JSON-RPC result is visible as one.
- The connection id is not looked up for the log's sake. The deps handed to the gateway are tapped, so the id
  is seen as the gateway's own `agent_resolve_token` answers go by: same calls, same order, same answers. A
  message the door answers without the gateway (tools/list, ping) never resolves a key, and its line says
  `conn=-` rather than inventing one. Nothing else about the credential is ever logged: not the key, not a
  prefix of it, not its hash. Client-supplied words (the asked revision, the client name) are logged only in a
  strict safe shape, and an error message is quoted with its quotes stripped. The logger cannot throw.
- The token door gets its own line in `api/agent.ts`: `[oauth] grant_type=<kind> outcome=<success|failure>
  status=<n>`. The grant kind is the one word of that request that is not a secret; codes, tokens and
  verifiers are never logged.

The guard is in `src/substrate/gateway/mcp.test.ts`, "the door's log line (round 7 observability,
31 December 2026)": an initialize line names the method, the resolved connection, the revision, the client and
the minted session; a tools/list line carries the tool count and the framing, in JSON and in SSE; an error
line carries the JSON-RPC code and message; a notification logs as a notification; a tool call names the tool
and the gateway's status; and no captured line, across initialize, tools/list, tool calls and a parse failure,
contains the raw bearer key — that case fails if the key string ever appears in a log line. The gateway,
connect and connections suites pass, and the typecheck is clean.

The readout for this round is a single Refresh click read against the new lines: the `[mcp]` line for
ChatGPT's one POST will say which method it carried, which connection it resolved to, and what it was answered
with. Whatever that line says is where round 8 starts; until it is read, there is no new hypothesis. The
round 5 `iss` branch (`fix-mcp-tools-5-iss-2026-12-31`) remains separate and unmerged, as before, so each
readout stays one variable at a time.

## Round 8: the discover answer was malformed — three required fields missing (31 December 2026)

The readout round 7 was built for, from one real Refresh click against the live build:

- `[mcp] method=server/discover conn=- outcome=result framing=sse` — 2026-12-31 01:49:20.089 EST, request
  id `vqv8r-1798699760089-2dda2c7b051e`, answered 200 in 23ms. No follow-up request of any kind.

ChatGPT's connector is discovery-first. Its one POST is `server/discover`, its opening move; in eight rounds it
has never sent initialize or tools/list on Refresh at all. Every earlier round probed the initialize-first flow,
which works perfectly from a terminal — and is a flow this client does not use to refresh its tools.

One correction to how this round was framed: `server/discover` is not a 2025-11-25 method. The official
2025-11-25 schema (modelcontextprotocol/modelcontextprotocol, `schema/2025-11-25/schema.json`) contains no
discover method and no DiscoverResult at all. The method is defined by the draft schema, byte-identical in the
published 2026-07-28 schema — the stateless revision: no initialize handshake, a discover opening, and every
later request stamped in `params._meta` with `io.modelcontextprotocol/protocolVersion` (a required key of that
revision's RequestMetaObject).

The root cause, proven field by field against that official schema. DiscoverResult's required fields are
`resultType`, `capabilities`, `supportedVersions`, `cacheScope` and `ttlMs`; the type has no `serverInfo`
property at all. The door's answer was `{ capabilities, serverInfo, instructions, supportedVersions }`:
**`resultType`, `cacheScope` and `ttlMs` were missing, and `serverInfo` was sent in their place.** A client
validating the answer against the schema refuses it whole — which is exactly the observed behaviour: an HTTP
200 carrying a result, then silence, and "Couldn't update the app. Try again".

The same audit over the other answers, both revisions:

- Session revisions (official 2025-11-25 schema): all conformant, and unchanged by this round. InitializeResult
  requires `capabilities`, `protocolVersion`, `serverInfo` (instructions optional) — the door returns exactly
  those, and that schema defines no `resultType` anywhere, so initialize must not grow one. ListToolsResult
  requires only `tools`; CallToolResult requires `content` (`isError` is a defined optional property); the
  empty list results require only their array; ping's EmptyResult requires nothing.
- The stateless revision (draft / 2026-07-28 schema): the base Result requires `resultType`; ListToolsResult,
  ListResourcesResult, ListPromptsResult and ListResourceTemplatesResult each require `resultType`,
  `cacheScope`, `ttlMs` and their array; CallToolResult requires `content` and `resultType`. There is no
  InitializeResult in this revision — it has no initialize.

What changed, in `src/substrate/gateway/mcp.ts`:

- `server/discover` is answered with the official DiscoverResult: `resultType: "complete"`, the capabilities,
  `supportedVersions` leading with `2026-07-28` followed by the session revisions, the instructions,
  `cacheScope: "public"` (the answer names nothing user-specific and resolves no connection — `conn=-` in the
  log line is the same fact) and `ttlMs: 300000`. `serverInfo` is gone from this answer.
- The shared methods gain the stateless fields only when the request carries the revision's stamp
  (`params._meta` holding `io.modelcontextprotocol/protocolVersion`): tools/list and the three empty lists add
  `resultType`, `cacheScope: "private"` (answered under a caller's key, so reusable only inside that same
  authorization) and `ttlMs: 60000`; tools/call and ping add `resultType`. No stamp, no change: every
  session-revision answer is byte-for-byte what it was, Claude's included — Claude never sends the stamp, and
  its initialize negotiation and events read are untouched.
- The initialize comment that claimed "ChatGPT negotiates 2025-06-18 or older" is corrected: round 7's log
  line disproved it.

The guard is in `src/substrate/gateway/mcp.test.ts`, "the discover answer and the stateless revision
(round 8, 31 December 2026)": the discover answer's key set is pinned to exactly the official fields, so
dropping any required field fails the suite; the answer is also pinned in the SSE framing ChatGPT was answered
in; a stamped tools/list, ping, tool call and the three empty lists carry the revision's required fields; and
the same calls unstamped are pinned to the old shapes, initialize's key set included at every session revision.
Round 7's logging cases and the no-credential-in-logs case still pass. Suites: mcp 37, the gateway folder 367,
connect and connections 402; the typecheck is clean.

The proof is one Refresh click: pass means ChatGPT proceeds past discover — watch the `[mcp]` lines for what
follows it (an initialize, or a stamped tools/list) and for a loaded tool list on the plugin page. Anything
less is another hypothesis. The round 5 `iss` branch (`fix-mcp-tools-5-iss-2026-12-31`) remains separate and
unmerged, as before, so each readout stays one variable at a time.

## Honest edges

- The first keyed live use is Dave's own connect: the live checks are the address, the discovery documents, registration and the 401;
  a real key is never used from this side.
- Menu names in Claude's and ChatGPT's settings move; the steps name them as they are today.
- ChatGPT's custom connectors need Developer Mode, which OpenAI offers on paid plans.
- Connecting this way gives the assistant a new key; any key it had before stops working.
