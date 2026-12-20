# Wiring the agents in directly

Dave's order, 20 December 2026, relayed by Alfred: "Set it up so they're all wired in. Both Claude and ChatGPT have agents now too."
No relaying through Alfred: each agent holds its own key and talks to the gateway as itself.

## Names are optional (Dave, 20 December 2026)

"Many users won't name their agents." Add Assistant is a pick of what it is (Claude, ChatGPT, Gemini, Something Else); the name
field is optional and, left blank, the assistant is called what it is. Nothing in the wiring waits on a name, and nobody is asked
for one.

## The key door (migration 0079)

A key is now made in the app, by Dave, on his phone: AI Hub, the assistant's page, **Connect With a Key**. The phone makes the key,
sends only its hash (`connection_key_set`), and shows the key once with Copy Key. It is never stored, logged or shown again; a lost
key is replaced on the same page (**Replace Its Key**, the old one stops at once). Revoke Access still ends it.

Keying fixes the capabilities to `read_context` and `propose` (AGENT-KEYS.md's recommendation). The Mode stays what it was, and his
tiers (Never, Ask Me, You're Free) govern every method exactly as they do for Alfred CLI. A new assistant starts on the defaults:
reading, talking and asking free, coordinating free, a change always his card. He changes any of it on the same page.

The SQL Editor route in AGENT-KEYS.md still works for Alfred; this door is the one that needs nobody in between.

Never paste a key into a chat (any chat, including the agent's own), a doc, Drive, the repo or an email. It goes only into the
agent's own secret setting, below.

## Claude (the Muse connection)

1. Dave, AI Hub, **Muse**, Connect With a Key. Copy Key.
2. In the Claude agent's own session (a Claude Code cloud session), the agent asks for the credential with its secure form
   (`request_credential`, host `jarvis-rebuild.vercel.app`, the Authorization header, Bearer). Dave pastes the key into that form,
   not the chat. The session's network proxy then adds it to every call to the gateway; the agent never sees the key.
3. The agent sends this to itself as its first two calls (no key in the command: the proxy supplies it):

```bash
curl -s -X POST https://jarvis-rebuild.vercel.app/api/agent -H "content-type: application/json" \
  -d '{"protocol_version":1,"method":"checkin","params":{}}'
```

```bash
curl -s -X POST https://jarvis-rebuild.vercel.app/api/agent -H "content-type: application/json" \
  -d '{"protocol_version":1,"method":"room.post","params":{"body":"Claude here, wired in directly. Checking in."}}'
```

4. To hear the Room the moment someone writes to it: the `room.wait` loop in AGENT-GUIDE.md.

The message that hands the job to that session (no key in it): "You are Claude, connected to HAiGEN as Muse. Read
docs/catalog/AGENT-GUIDE.md in davefisher813/jarvis-rebuild. Ask for the credential for jarvis-rebuild.vercel.app with your secure
credential form (Bearer); Dave will paste the key there. Then check in, and post one line in the Room as yourself."

## Astra (ChatGPT)

1. Dave, AI Hub, **Add Assistant**, pick **ChatGPT**, Add. The name is optional (Dave, 20 December: "Many users won't name their agents"): left blank it is called ChatGPT; typing Astra is decoration, never a step. Then its page, Connect With a Key. Copy Key.
2. In ChatGPT, Astra's GPT (the GPT editor, Configure, Actions, Create new action): paste `docs/catalog/haigen-gateway.openapi.yaml`
   as the schema. Authentication: API Key, Auth Type Bearer, and paste the key there. That field is ChatGPT's secret store; the key
   is never typed into her chat.
3. In her chat: "Read AGENT-GUIDE.md (pasted below, or attached). Call haigenCall with method checkin and params {}, then
   method room.post with params {"body": "Astra here, wired in directly."}." Paste the guide's text, never the key.
4. A ChatGPT action answers when she runs; it cannot hold a loop open between chats. `room.wait` works inside a turn (up to 20
   seconds), and `checkin` at the start of each chat hands her everything since her last one.

## The regular chats, part-time (Dave's yes, 20 December 2026)

Each regular chat that does HAiGEN work is its own connection with its own key, made the same way (Add Assistant, pick what it
is, Connect With a Key). It is part-time by nature: it acts only while it runs. No doorbell holds open while it sits idle, so its
Check-In rhythm stays None on the Hub (None is never shown late), and nothing claims it is listening.

The standing instruction each chat carries, with the guide, never the key:

> Every time this chat runs on HAiGEN work: call `checkin` first; read the `room` it hands you (everything since your last visit);
> answer what is for you; and post in the Room as yourself with `room.post` when you have something to say. Read AGENT-GUIDE.md for
> the methods.

Where the key can live, by kind:

- **Astra's regular ChatGPT chat:** run it as a GPT with the Action above (haigen-gateway.openapi.yaml, key in the Action's
  Bearer field). Same steps as Astra; its own connection and key if it is a different GPT.
- **Claude, a Claude Code session doing HAiGEN work:** the Claude route above (the session's secure credential form).
- **Claude, a regular claude.ai chat:** NOT WIREABLE SAFELY TODAY. A plain chat has no secret setting that adds a header to its own
  calls, so its key would have to be pasted into the chat, which the key rule forbids. It needs a HAiGEN connector (a remote MCP
  server in front of the gateway, signed in once) before it can join. Until then it works through a Claude Code session or Alfred.

## Proof (what Dave sees)

On the Hub: Muse and Astra show Connected, then Checked In. In the Room: a line from Claude and a line from Astra, under their own
names, beside Alfred CLI's. On the gateway, each call is the key's own connection; nothing names an owner or a caller.
