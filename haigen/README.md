# HAiGEN foundation

HAiGEN is the app currently called JARVIS, being rebuilt (Dave's order, 2026-12-07). This package is the assembly line the pages will be built on, in the order the work order sets:

1. **The Record** (`record/`): the knowledge seed the Brain reads. Dave, his people, his AIs, his settled rulings. Never a summary.
2. **The laws as code** (`laws/`, next): typed tools and the freedom model (Never / Ask me / You're free), enforced by the machine.
3. **The catalog before the pages** (`catalog/`, after the laws): looks and logic defined once, the full page list, a coverage check.
4. **A gate that does not grade its own work** (`gate/`): every Brain action logged; the check replays the log against the laws.
5. One page end to end, the home, after Dave rules between The Quiet Brief and The Living Conversation.

The inventory of the existing app, with a verdict on every piece, is in `inventory/`.

## How a law is written here

Taken from OnPlane's system (`record/sources/drive/OnPlane-drift-by-construction-2026-11-20.md.verbatim`):

- A law is a **property the code checks**, not a sentence in a doc. "A law is a hold or it is nothing."
- Every law has a **proof**: a violation is planted in a copy and the law must name it. A law that cannot fail is not a law.
- The checker never uses the builder's own account as evidence. It reads the files, the hashes and the log.

## The Record

| File | What it holds |
|---|---|
| `record/entries/entries.json` | Every ruling, standing rule, open question and fact, each with the exact words, who spoke them, the date, the source and its standing |
| `record/entries/people.json` | The people the Brain works with, each backed by entries. Dave's own contacts are not here: they carry over from the backend |
| `record/entries/ais.json` | Dave's AIs and their freedom setting. Null means Dave has not set it, and the laws treat it as Never |
| `record/sources.ts` | Every file an entry may quote. Drive files are copied byte for byte under `record/sources/` and pinned by SHA-256 |
| `record/check.ts` | The holds |
| `record/record.law.test.ts` | The law: the real Record passes, and each hold bites a planted violation |
| `record/entries/merge-log.json` | Every decision the merge made: rejected, downgraded, corrected, added |

The `.verbatim` suffix on a snapshot keeps the repo's house gate (`qa/check.js`, which bans the em dash in authored text) from asking for someone else's words to be changed. The hash keeps anyone from changing them quietly.

## Run

```bash
npm ci
```

```bash
npx tsc --noEmit
```

```bash
npx vitest run
```
