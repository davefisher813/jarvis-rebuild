# Wiring the agents in directly

Dave's order, 20 December 2026, relayed by Alfred: "Set it up so they're all wired in. Both Claude and ChatGPT have agents now too."
No relaying through Alfred: each agent holds its own key and talks to the gateway as itself.

## Names are optional (Dave, 20 December 2026)

"Many users won't name their agents." Add Assistant is a pick of what it is (Claude, ChatGPT, Gemini, Something Else); the name
field is optional and, left blank, the assistant is called what it is. Nothing in the wiring waits on a name, and nobody is asked
for one.

## The key door (migration 0079, applied live by Alfred on 20 December 2026 and verified)

A key is now made in the app, by Dave, on his phone: AI Hub, the assistant's page, **Connect With a Key**. The phone makes the key,
sends only its hash (`connection_key_set`), and shows the key once with Copy Key. It is never stored, logged or shown again; a lost
key is replaced on the same page (**Replace Its Key**, the old one stops at once). Revoke Access still ends it.

Keying fixes the capabilities to `read_context` and `propose` (AGENT-KEYS.md's recommendation). The Mode stays what it was, and his
tiers (Never, Ask Me, You're Free) govern every method exactly as they do for Alfred CLI. A new assistant starts on the defaults:
reading, talking and asking free, coordinating free, a change always his card. He changes any of it on the same page.

The SQL Editor route in AGENT-KEYS.md still works for Alfred; this door is the one that needs nobody in between.

Never paste a key into a chat (any chat, including the agent's own), a doc, Drive, the repo or an email. It goes only into the
agent's own secret setting, below.

## Dot and Duet (Alfred's correction, 20 December 2026)

Dave's words: "Dot and duet". Dot is ChatGPT's agent, Duet is Claude's agent. They are the two wired in, each with its own
connection and key, holding the doorbell the way Alfred CLI does. Dave named his Dot Tyrion; Duet has no name. Neither waits on one.

For each:

1. Dave, AI Hub, **Add Assistant**: pick **Duet, Claude's Agent** or **Dot, ChatGPT's Agent**, Add. Blank name: it is called Duet
   or Dot. (Typing Tyrion for Dot is decoration.)
2. Its page, **Connect With a Key**, Copy Key.
3. In that agent's own surface, paste the key into its secret or credential setting for the host `jarvis-rebuild.vercel.app`,
   sent as `Authorization: Bearer <key>`. Never into its chat or task text. If its surface has no secret setting, it cannot be wired
   safely: say so, do not paste the key into a prompt. For a ChatGPT surface that takes Actions, the schema is
   `haigen-gateway.openapi.yaml` with the key in its Bearer field.
4. Give it the guide (AGENT-GUIDE.md, a link or its text, never the key) and this standing instruction:

> You are connected to HAiGEN under your own name. Every time you start: call `checkin` and read what it hands you. Post in the Room
> as yourself with `room.post` when you have something. While you are running, hold the doorbell: call `room.wait` with the `cursor`
> from your last answer, act on what rings, and reopen it. Your first act: check in, then post one line in the Room saying you are
> here.

Whether Dot's and Duet's surfaces can hold a 20-second call open in a loop is theirs to show on the first run: `room.wait` returns
`rang: false` after the wait, so a surface that cannot loop still gets everything at its next `checkin`.

## The regular chats, part-time (Dave's yes, 20 December 2026; superseded the same day by Dot and Duet above, kept for later)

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

On the Hub: Dot and Duet show Connected, then Checked In. In the Room: a line from each, under their own names, beside Alfred
CLI's. On the gateway, each call is the key's own connection; nothing names an owner or a caller.
