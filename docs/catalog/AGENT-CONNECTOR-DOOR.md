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
  - Token: opened only with the PKCE verifier; the access token is the assistant's key. No refresh token.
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

## Honest edges

- The first keyed live use is Dave's own connect: the live checks are the address, the discovery documents, registration and the 401;
  a real key is never used from this side.
- Menu names in Claude's and ChatGPT's settings move; the steps name them as they are today.
- ChatGPT's custom connectors need Developer Mode, which OpenAI offers on paid plans.
- Connecting this way gives the assistant a new key; any key it had before stops working.
