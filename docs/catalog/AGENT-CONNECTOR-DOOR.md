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

## Rounds 3 and 4: the door proven healthy, and what is left (31 December 2026)

Round 2 landed (bfb52658) and the proof still failed: the plugin was deleted and re-added fresh, consent signed in as
Dave with Dot picked, the plugin page showed Connected — and Refresh failed three more times, zero tools, with "We
couldn't confirm the connection" right after Allow. The Dec-30 caching theory died with the re-add. So the hunt went
over the server twice more:

- Round 3, direct probes against production: both discovery documents serve the round-2 metadata; a forged refresh
  token answers 400 invalid_grant (the refresh branch is live); dynamic registration works; driving /mcp with a
  genuine agent key answers initialize 200 at protocol revisions 2025-06-18, 2025-03-26 and 2025-11-25, tools/list
  200 with 41 tools, tools/call 200. The OAuth access token is the assistant's key verbatim (oauth.ts `exchange()`),
  so there is no second token format for the two doors to disagree about. Tool schemas are valid under JSON Schema
  draft-07 and 2020-12. No server-side defect found, and no branch was made.
- Round 4, the whole ChatGPT shape, exercised as ChatGPT exercises it: a genuine flow from the terminal — register,
  the PKCE code exchange carrying the `resource` parameter, the token exchange, an immediate refresh in three
  variants, then initialize and tools/list with the OAuth-issued token — under all three client-auth methods (none,
  client_secret_post, client_secret_basic). 200 at every step, the same key back every time. The tool payload was
  audited against OpenAI's published connector rules: the dotted-name suspicion is dead (the door already maps
  `room.post` to `room_post`; every name matches `^[a-zA-Z0-9_-]+$`, unique, no collisions after normalization),
  titles and descriptions present on all 41, annotations explicit and truthful. ChatGPT-shaped replays (SSE-only and
  JSON-only Accept, a GET on /mcp, the initialized notification, batched requests) answer exactly as the plain probes
  do. No server-side defect found, and no branch was made.

What that leaves, ranked by the evidence: a documented ChatGPT-platform failure with this exact signature — OAuth and
/token succeed, the plugin page shows Connected, and ChatGPT never sends a single POST /mcp, so no tools ever load,
and deleting and recreating the app does not cure it (an OpenAI developer-community report matches it point for
point). And one decisive experiment still unrun: the door's own request log during a single Refresh attempt would
show whether ChatGPT reaches /token, /mcp, or nothing at all. Those logs sit behind a Vercel team-access approval
only Dave can click.

## Round 5: the iss experiment (31 December 2026)

The round-4 audit found exactly one place where the door takes a spec fallback instead of the primary path: RFC
9207's `iss`. The metadata never advertised `authorization_response_iss_parameter_supported`, and the authorize
answer carried no `iss`, so a client that supports the parameter must use its per-connection callback
(`https://chatgpt.com/connector/oauth/{id}`) instead of the stable one. Registration accepts both callbacks, and
round 4's simulated flow over the stable redirect succeeded end to end — so this is NOT a proven defect. It is a
labeled, one-variable experiment: spec-positive, and neutral for Claude, whose connector does not depend on the
fallback.

- `authorizationServerMetadata` now advertises `authorization_response_iss_parameter_supported: true`.
- `issueCode` takes the request origin (api/agent.ts passes the same value the metadata advertises as `issuer`) and
  every answer that goes back to the client — the code, and the access_denied refusal alike — carries `iss` set to
  that exact issuer string. The outright refusals sent before a return address is validated are not redirects and
  carry none, as they must not.
- Nothing else changed: no tool names, no grant behavior, no token formats, no consent flow.

The guard is in `src/substrate/gateway/mcp.test.ts`, "the iss answer (RFC 9207 experiment, 31 December 2026)": the
flag in the metadata, `iss` on a successful answer equal to the metadata's issuer, and `iss` on the refusal. All
three fail on the pre-fix code — proven by running the file with the fix stashed: 24 passed, exactly those 3 failed.

The readout is a plugin reconnect plus Refresh once this lands. If the tools load, the fallback was the break. If
they still do not, the iss variable is dead too and the evidence points inside ChatGPT's connector handling — and
the Vercel log look above is the only experiment left on this side.

## Honest edges

- The first keyed live use is Dave's own connect: the live checks are the address, the discovery documents, registration and the 401;
  a real key is never used from this side.
- Menu names in Claude's and ChatGPT's settings move; the steps name them as they are today.
- ChatGPT's custom connectors need Developer Mode, which OpenAI offers on paid plans.
- Connecting this way gives the assistant a new key; any key it had before stops working.
